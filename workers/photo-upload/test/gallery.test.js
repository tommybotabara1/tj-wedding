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

  it('needs the guest password', async () => {
    expect((await call(req('GET', '/gallery', { password: null }), svc)).status).toBe(403);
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
    expect(await get()).toMatchObject({ top: [], lanterns: null });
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
