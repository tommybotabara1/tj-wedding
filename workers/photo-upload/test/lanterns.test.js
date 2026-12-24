import { describe, it, expect, beforeEach } from 'vitest';
import { env } from 'cloudflare:workers';
import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { handle } from '../src/index.js';
import { rank, squareOf } from '../src/lanterns.js';
import { createEntry, getEntry, getSettings, putSetting } from '../src/store.js';
import { fakeGoogle, svcFor, req, resetDb } from './helpers.js';

const NOW = Date.UTC(2026, 11, 27, 10, 0, 0);
const game = (o = {}) => ({ closedAt: null, given: [], champion: null, ...o });
let seq = 0;
// `squares` lit one after another by one phone, starting at t.
const lit = (device, squares, t, guest = 'G ' + device) =>
  squares.map((square, i) => ({ id: 'e' + (seq++), device, guest, square, done_at: t + i }));
const ROW = [0, 1, 2, 3, 4];
const names = (list) => list.map((c) => c && c.device);

describe('ranking', () => {
  it('orders the first five by when the row was finished, not when it was started', () => {
    const rows = [...lit('slow', [0, 1, 2, 3], 1), { id: 'z', device: 'slow', guest: 'G slow', square: 4, done_at: 100 }, ...lit('fast', ROW, 50)];
    const r = rank(rows.sort((a, b) => a.done_at - b.done_at), game());
    expect(names(r.five)).toEqual(['fast', 'slow', null, null, null]);
    expect(r.five[0].rowAt).toBe(54);
  });

  it('counts rows through the free centre with four photos, in every direction', () => {
    for (const line of [[10, 11, 13, 14], [2, 7, 17, 22], [0, 6, 18, 24], [4, 8, 16, 20]]) {
      expect(names(rank(lit('a', line, 1), game()).five)[0]).toBe('a');
    }
    expect(rank(lit('a', [0, 1, 2, 3], 1), game()).five[0]).toBe(null);
  });

  it('a first-five phone cannot also win the most lanterns, and the sixth row can', () => {
    const rows = ['a', 'b', 'c', 'd', 'e', 'f'].flatMap((d, i) => lit(d, d === 'a' ? [...ROW, 5, 6, 7] : ROW, 100 * (i + 1)));
    const r = rank(rows, game());
    expect(names(r.five)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(names(r.most)).toEqual(['f']);
  });

  it('breaks a tie on lanterns by who got there first; a second photo of a square adds nothing', () => {
    const rows = [...lit('late', [0, 1, 7], 50), ...lit('early', [0, 1, 7], 10), ...lit('dup', [0, 0, 0, 0, 1], 1)].sort((a, b) => a.done_at - b.done_at);
    expect(rank(rows, game()).most.map((c) => [c.device, c.count])).toEqual([['early', 3], ['late', 3], ['dup', 2]]);
  });

  it('swapping a picture later does not lose the row time', () => {
    const rows = [...lit('a', ROW, 1), ...lit('b', ROW, 50), ...lit('a', [2], 99)];
    expect(rank(rows, game()).five[0]).toMatchObject({ device: 'a', rowAt: 5, count: 5 });
  });

  it('one phone, one prize, whatever names it plays under; name spelling is forgiving', () => {
    const rows = [...lit('a', ROW, 1, 'Ana'), ...lit('a', ROW, 20, 'Ben'), ...lit('b', [0, 1], 40, 'Maria  Santos'), ...lit('b', [2], 50, 'maria santos')];
    const r = rank(rows, game());
    expect(r.five.filter(Boolean).map((c) => c.name)).toEqual(['Ana']);
    expect(r.most.map((c) => [c.device, c.count])).toEqual([['b', 3]]);
  });

  it('a given prize keeps its spot when photos go; the others move up around it', () => {
    const given = [{ card: 'b|g b', device: 'b', name: 'G b', rowAt: 14, slot: 2 }];
    const r = rank([...lit('c', ROW, 30), ...lit('d', ROW, 60)], game({ given }));
    expect(names(r.five)).toEqual(['c', 'b', 'd', null, null]);
    expect(r.five[1]).toMatchObject({ given: true, rowAt: 14, count: 0 });
  });

  it('nothing counts after the game closes', () => {
    const r = rank(lit('a', ROW, 10), game({ closedAt: 13 }));
    expect(r.five[0]).toBe(null);
    expect(r.most[0].count).toBe(4);
  });

  it('squareOf takes only real, non-free squares', () => {
    expect([0, 24, 12, 25, -1, 1.5, '3', null, undefined].map(squareOf)).toEqual([0, 24, null, null, null, null, null, null, null]);
  });
});

describe('the game through the API', () => {
  let google, svc, now;
  beforeEach(async () => { await resetDb(); google = fakeGoogle(); now = NOW; svc = svcFor({ google, now: () => now }); });

  async function call(request) {
    const ctx = createExecutionContext();
    const res = await handle(request, env, ctx, svc);
    await waitOnExecutionContext(ctx);
    return res;
  }
  const post = (path, json) => call(req('POST', path, { json }));
  const act = async (json) => { const r = await call(req('POST', '/admin/act', { json: { by: 'M', ...json }, admin: 'test admin' })); return { status: r.status, body: await r.json() }; };
  const screen = async () => (await call(req('GET', '/screen'))).json();
  const place = async (device, guest) => (await post('/lanterns', { device, guest })).json();

  async function send(device, guest, square) {
    now += 1000;
    const s = await (await post('/start', { name: 'a.jpg', type: 'image/jpeg', size: 4, guest, device, square })).json();
    now += 1000;
    await call(req('PUT', '/chunk', { body: new Uint8Array(4), headers: { 'X-Upload-Session': s.session, 'Content-Range': 'bytes 0-3/4' } }));
    return s;
  }
  const row = async (device, guest, squares = [10, 11, 13, 14]) => { let s; for (const q of squares) s = await send(device, guest, q); return s; };

  it('an upload records its square and landing time, and the phone learns its place', async () => {
    expect((await place('p1', 'Ana')).place).toBe(null);
    const s = await row('p1', 'Ana');
    expect(await getEntry(env.DB, s.entry)).toMatchObject({ square: 14, done_at: now });
    expect(await place('p1', 'ana ')).toMatchObject({ open: true, closed: false, place: 1, rowAt: now, given: false, other: null, left: 4 });
    expect((await place('p1', 'Ben')).other).toBe('Ana');
    expect((await place('p2', 'Ana')).place).toBe(null);
  });

  it('an unfinished upload lights nothing, and asking again does not move the time', async () => {
    const s = await (await post('/start', { name: 'a.jpg', type: 'image/jpeg', size: 4, guest: 'A', device: 'd', square: 1 })).json();
    expect((await getEntry(env.DB, s.entry)).done_at).toBe(null);
    const done = await send('d', 'A', 2);
    const at = now;
    now += 60000;
    await call(req('GET', '/status?size=4', { headers: { 'X-Upload-Session': done.session } }));
    expect((await getEntry(env.DB, done.entry)).done_at).toBe(at);
  });

  it('photos before the opening do not count, but the photo contest being closed does not stop the game', async () => {
    now = Date.UTC(2026, 11, 26, 12);
    expect((await getEntry(env.DB, (await send('d', 'A', 1)).entry)).square).toBe(null);
    expect((await place('d', 'A')).open).toBe(false);
    now = NOW;
    await putSetting(env.DB, 'contest', 'closed');
    expect((await getEntry(env.DB, (await send('d', 'A', 1)).entry)).square).toBe(1);
  });

  it('removing a photo darkens the square, unless the prize was given', async () => {
    const s = await row('p1', 'Ana');
    await act({ action: 'remove', entry: s.entry });
    expect((await place('p1', 'Ana')).place).toBe(null);
    const t = await send('p1', 'Ana', 14);
    const st = (await act({ action: 'lantern-give', card: 'p1|ana' })).body;
    expect(st.lanterns.five[0]).toMatchObject({ name: 'Ana', given: true });
    expect((await act({ action: 'lantern-give', card: 'p1|ana' })).status).toBe(409);
    await act({ action: 'remove', entry: t.entry });
    expect(await place('p1', 'Ana')).toMatchObject({ place: 1, given: true });
    expect((await act({ action: 'lantern-ungive', card: 'p1|ana' })).body.lanterns.five[0]).toBe(null);
  });

  it('close hides the counts from the wall, reveal shows the winner, reopen undoes both', async () => {
    await row('p1', 'Ana');
    await row('p2', 'Ben', [0, 1, 2]);
    await act({ action: 'screen', mode: 'lanterns' });
    let s = await screen();
    expect(s.mode).toBe('lanterns');
    expect(s.lanterns.five[0].name).toBe('Ana');
    expect(s.lanterns.most).toEqual([{ name: 'Ben', count: 3 }]);
    expect(JSON.stringify(s)).not.toContain('p1'); // no phone ids on the wall
    expect((await act({ action: 'lantern-reveal', card: 'p2|ben' })).status).toBe(409); // still open
    expect((await act({ action: 'screen', mode: 'lanterns-winner' })).status).toBe(409);

    await act({ action: 'lantern-close' });
    await send('p2', 'Ben', 3);
    s = await screen();
    expect(s.lanterns).toMatchObject({ closed: true, most: [], champion: null });
    expect(JSON.stringify(s.lanterns)).not.toContain('Ben');
    expect((await act({ action: 'lantern-reveal', card: 'p9|x' })).status).toBe(409); // not who is on top
    expect((await act({ action: 'lantern-reveal', card: 'p2|ben' })).status).toBe(200);
    s = await screen();
    expect(s.mode).toBe('lanterns-winner');
    expect(s.lanterns.champion).toEqual({ name: 'Ben', count: 3 });

    await act({ action: 'lantern-reopen' });
    s = await screen();
    expect(s.mode).toBe('lanterns');
    expect(s.lanterns).toMatchObject({ closed: false, champion: null, most: [{ name: 'Ben', count: 4 }] });
  });

  it('practice is its own game, and clearing puts the real one back', async () => {
    now = Date.UTC(2026, 11, 25, 4);
    await createEntry(env.DB, { id: 'real', device: 'r', guest: 'Real', kind: 'photo', drive_id: 'x', created_at: 1, square: 0, done_at: 1 });
    await putSetting(env.DB, 'lanterns', JSON.stringify({ closedAt: 9, given: [], champion: null }));
    await act({ action: 'practice-start' });
    await row('p1', 'Ana');
    let st = (await act({ action: 'screen', mode: 'lanterns' })).body.lanterns;
    expect(st.closedAt).toBe(null);
    expect(st.five[0].name).toBe('Ana');
    expect(st.most).toEqual([]);
    st = (await act({ action: 'practice-clear' })).body.lanterns;
    expect(st).toMatchObject({ closedAt: 9, five: [null, null, null, null, null], most: [{ name: 'Real', count: 1 }] });
  });

  it('reset everything clears the game', async () => {
    now = Date.UTC(2026, 11, 25, 4);
    await putSetting(env.DB, 'lanterns', JSON.stringify({ closedAt: 9, given: [{ card: 'a|a', device: 'a', name: 'A', rowAt: 1, slot: 1 }], champion: { name: 'A', count: 2 } }));
    await act({ action: 'reset-all' });
    expect((await getSettings(env.DB)).lanterns).toEqual({ closedAt: null, given: [], champion: null });
  });

  it('the control page can look at one card\'s photos; guests cannot', async () => {
    await row('p1', 'Ana', [3, 4]);
    const r = await call(req('POST', '/admin/lantern', { json: { card: 'p1|ana' }, admin: 'test admin' }));
    expect((await r.json()).photos.map((p) => p.square)).toEqual([3, 4]);
    expect((await call(req('POST', '/admin/lantern', { json: { card: 'p1|ana' } }))).status).toBe(403);
    expect((await post('/lanterns', { device: 'p1' })).status).toBe(400);
  });
});
