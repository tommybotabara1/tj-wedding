import { describe, it, expect, beforeEach } from 'vitest';
import { env } from 'cloudflare:workers';
import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { handle } from '../src/index.js';
import { createEntry, putSetting, setOperator, markRemoved } from '../src/store.js';
import { fakeGoogle, svcFor, req, resetDb } from './helpers.js';

const NOW = Date.UTC(2026, 11, 28, 2, 0, 0);

async function call(request, svc) {
  const ctx = createExecutionContext();
  const res = await handle(request, env, ctx, svc);
  await waitOnExecutionContext(ctx);
  return res;
}

let seq;
const mk = (id, over = {}) => createEntry(env.DB, {
  id, device: 'dev-' + id, guest: 'Guest ' + id, moment: null, kind: 'photo', mime: 'image/jpeg',
  drive_id: 'drive-' + id, copy_id: 'copy-' + id, check_state: 'shown', fit: 7, quality: 6,
  created_at: NOW - 100000 + (seq++), ...over,
});

describe('GET /gallery', () => {
  let svc;
  beforeEach(async () => {
    await resetDb();
    seq = 0;
    svc = svcFor({ google: fakeGoogle(), now: NOW });
  });
  const get = async (from) => (await call(req('GET', '/gallery' + (from ? '?from=' + from : '')), svc)).json();

  it('is open to anyone', async () => {
    expect((await call(req('GET', '/gallery', { password: null }), svc)).status).toBe(200);
  });

  it('pages through every photo once, newest first', async () => {
    for (let i = 0; i < 130; i++) await mk('p' + i, i % 13 === 0 ? { kind: 'video' } : {});
    const a = await get();
    expect(a).toMatchObject({ total: 130, photos: 120, videos: 10, next: 120 });
    expect(a.items).toHaveLength(120);
    expect(a.items[0].id).toBe('p129');
    const b = await get(a.next);
    expect(b.next).toBeNull();
    expect(b).not.toHaveProperty('top');
    expect(new Set([...a.items, ...b.items].map((i) => i.id)).size).toBe(130);
  });

  it('leaves out the photo booth, which moved to the official album', async () => {
    await mk('ok');
    await mk('strip', { device: 'photobooth', guest: 'Photo booth' });
    await mk('clip', { device: 'photobooth', guest: 'Photo booth', kind: 'video' });
    const r = await get();
    expect(r.items.map((i) => i.id)).toEqual(['ok']);
    expect(r).toMatchObject({ total: 1, photos: 1, videos: 0 });
  });

  it('leaves out held, hidden, removed, unfinished and practice photos, and never sends the phone id', async () => {
    await mk('ok');
    await mk('held', { check_state: 'held' });
    await mk('hid'); await setOperator(env.DB, 'hid', 'hidden');
    await mk('gone'); await markRemoved(env.DB, 'gone', NOW);
    await mk('half', { drive_id: null });
    await mk('prac', { practice: 1 });
    const r = await get();
    expect(r.items.map((i) => i.id)).toEqual(['ok']);
    expect(r.total).toBe(1);
    expect(JSON.stringify(r)).not.toContain('dev-');
  });

  it('without saved results there is no top and no lantern list', async () => {
    await mk('a', { moment: 'aisle' });
    expect(await get()).toMatchObject({ top: [], lanterns: null, cards: [] });
  });

  it('brings the saved results: top in order, tidy names, a photo taken back drops out', async () => {
    for (const id of ['a', 'b', 'c']) await mk(id, { moment: 'aisle', guest: id === 'a' ? 'DELA CRUZ, ana' : 'Ben' });
    const lanterns = { most: { name: 'Kris', count: 20, total: 24 }, five: [{ name: 'Fran', rowAt: 5 }] };
    await putSetting(env.DB, 'results', JSON.stringify({ top: { aisle: ['c', 'b', 'a', 'zzz'] }, lanterns, names: { 'DELA CRUZ, ana': 'Ana Dela Cruz' } }));
    await markRemoved(env.DB, 'b', NOW);
    const r = await get();
    expect(r.lanterns).toEqual(lanterns);
    expect(r.top).toHaveLength(1);
    expect(r.top[0]).toMatchObject({ id: 'aisle', title: 'Here comes the bride' });
    expect(r.top[0].items.map((i) => [i.id, i.guest])).toEqual([['c', 'Ben'], ['a', 'Ana Dela Cruz']]);
    expect(r.items.find((i) => i.id === 'a').guest).toBe('Ana Dela Cruz');
  });

  it('lists every lantern card and opens one, without the photos that miss their square', async () => {
    const lit = (id, device, guest, square, at, over = {}) => mk(id, { device, guest, square, done_at: at, ...over });
    for (const [i, q] of [0, 1, 2, 3, 4].entries()) await lit('k' + q, 'dev-k', 'kris', q, 100 + i);
    for (const [i, q] of [10, 11, 13, 14].entries()) await lit('f' + q, 'dev-f', 'Fran', q, 200 + i);
    await lit('f14b', 'dev-f', 'Fran', 14, 300);
    await lit('f9', 'dev-f', 'Fran', 9, 301, { check_state: 'held' });
    await lit('l0', 'dev-l', 'Leo', 0, 302);
    await lit('late', 'dev-l', 'Leo', 1, 999);
    await lit('prac', 'dev-p', 'Pia', 1, 303, { practice: 1 });
    expect((await get()).cards).toEqual([]); // nothing until the results are saved
    expect((await call(req('GET', '/card?id=k0'), svc)).status).toBe(404);
    await putSetting(env.DB, 'results', JSON.stringify({
      lanterns: { most: { name: 'Kris', count: 3, total: 24 }, five: [{ name: 'Fran', rowAt: 203 }] },
      names: { kris: 'Kris' }, misses: ['k0', 'k1', 'l0'], until: 900,
    }));
    const r = await get();
    expect(r.cards).toEqual([
      { id: 'f10', name: 'Fran', count: 5, rowAt: 203, prize: 1 },
      { id: 'k0', name: 'Kris', count: 3, rowAt: null, prize: 'most' },
      { id: 'l0', name: 'Leo', count: 0, rowAt: null, prize: null },
    ]);
    const res = await call(req('GET', '/card?id=f10'), svc);
    const fran = await res.json();
    expect(fran).toMatchObject({ name: 'Fran', count: 5, rowAt: 203, prize: 1 });
    expect(fran.squares).toHaveLength(25);
    expect(fran.squares.map((s, i) => (s.line ? i : -1)).filter((i) => i >= 0)).toEqual([10, 11, 12, 13, 14]);
    expect(fran.squares[12]).toEqual({ free: true, line: true });
    expect(fran.squares[14]).toMatchObject({ sent: true, counts: true, item: { id: 'f14b', guest: 'Fran' } });
    expect(fran.squares[9]).toMatchObject({ sent: true, counts: true, item: null });
    expect(fran.squares[0]).toMatchObject({ sent: false, counts: false, item: null });
    expect(fran.squares[0].ask).toBeTruthy();
    const kris = await (await call(req('GET', '/card?id=k0'), svc)).json();
    expect(kris.squares[0]).toMatchObject({ sent: true, counts: false, item: { id: 'k0', guest: 'Kris' } });
    expect(kris.squares[2].counts).toBe(true);
    for (const x of [r, fran, kris]) expect(JSON.stringify(x)).not.toContain('dev-');
    expect((await call(req('GET', '/card?id=k0', { password: null }), svc)).status).toBe(200);
  });

  it("a copy's link also opens its thumbnail, and falls back to the copy", async () => {
    const g = svc.google;
    const { id } = await g.createSmall({ name: 'x', parents: [], type: 'image/jpeg', bytes: new Uint8Array([1, 2, 3]) });
    await mk('t1', { copy_id: id }); await mk('t2', { copy_id: id });
    const links = Object.fromEntries((await get()).items.map((i) => [i.id, new URL(i.copy.replace('/copy?', '/thumb?'))]));
    const open = async (u) => { const r = await call(new Request(u), svc); return [r.status, [...new Uint8Array(await r.arrayBuffer())]]; };
    expect(await open(links.t1)).toEqual([200, [1, 2, 3]]);
    g.files.get(id).thumbnail = new Uint8Array([9]);
    expect(await open(links.t2)).toEqual([200, [9]]);
    links.t2.searchParams.set('s', 'nope');
    expect((await open(links.t2))[0]).toBe(404);
  });
});
