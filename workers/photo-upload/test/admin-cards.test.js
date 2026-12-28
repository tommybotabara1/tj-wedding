/* The Lanterns tab after the wedding: marking squares, and the winners. */
import { it, expect, beforeEach } from 'vitest';
import { env } from 'cloudflare:workers';
import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { handle } from '../src/index.js';
import { createEntry, getResults, putSetting, recentLog } from '../src/store.js';
import { fakeGoogle, svcFor, req, resetDb } from './helpers.js';

const NOW = Date.UTC(2026, 11, 28, 8, 0, 0);
const ADMIN = 'test admin';
let svc;
async function call(request) {
  const ctx = createExecutionContext();
  const res = await handle(request, env, ctx, svc);
  await waitOnExecutionContext(ctx);
  return { status: res.status, body: await res.json() };
}
const admin = (path, json) => call(req('POST', path, { json: { by: 'Maya', ...json }, admin: ADMIN, password: null }));
const cards = (json = {}) => admin('/admin/cards', json);
const mark = (entry, ok) => admin('/admin/act', { action: 'lantern-mark', entry, ok });
const lit = (id, guest, square, at, over = {}) => createEntry(env.DB, {
  id, device: 'dev-' + guest, guest, square, kind: 'photo', mime: 'image/jpeg', drive_id: 'd-' + id, copy_id: 'c-' + id,
  check_state: 'shown', created_at: at, done_at: at, ...over,
});

beforeEach(async () => {
  await resetDb();
  svc = svcFor({ google: fakeGoogle(), now: NOW });
  // Ana: a full first row, but its first photo was called wrong. Ben: a later full row. Cy: the most of the rest.
  for (const q of [0, 1, 2, 3, 4]) await lit('a' + q, 'ana', q, 100 + q);
  for (const q of [0, 1, 2, 3, 4]) await lit('b' + q, 'Ben', q, 200 + q);
  for (const q of [0, 1, 2]) await lit('c' + q, 'Cy', q, 300 + q);
  await putSetting(env.DB, 'results', JSON.stringify({
    top: { aisle: ['x'] }, names: { ana: 'Ana' }, misses: ['a0'], until: 900,
    lanterns: { most: { name: 'Ana', count: 4, total: 24 }, five: [{ name: 'Ben', rowAt: 204 }] },
  }));
});

it('needs the control password, and says nothing before results are saved', async () => {
  expect((await call(req('POST', '/admin/cards', { json: {} }))).status).toBe(403);
  await putSetting(env.DB, 'results', '');
  expect((await cards()).body).toEqual({ cards: [], winners: null });
  expect((await mark('a0', true)).status).toBe(404);
  const final = async () => (await call(req('GET', '/admin/state', { admin: ADMIN, password: null }))).body.lanterns.final;
  expect(await final()).toBe(false);
  await putSetting(env.DB, 'results', JSON.stringify({ lanterns: { most: { name: 'Ana', count: 4 }, five: [] } }));
  expect(await final()).toBe(true);
});

it('lists the cards and opens one', async () => {
  await lit('a9', 'ana', 9, 400, { check_state: 'held' });
  const r = (await cards()).body;
  expect(r.winners).toBe(null);
  expect(r.cards.find((c) => c.name === 'Ana')).toEqual({ id: 'a0', name: 'Ana', count: 5, wrong: 1, prize: 'most' });
  const one = (await cards({ id: 'a0' })).body;
  expect(one.squares).toHaveLength(25);
  expect(one.squares[12]).toEqual({ free: true });
  expect(one.squares[0]).toMatchObject({ sent: true, ok: false, ready: true, shown: true, photo: { id: 'a0', guest: 'Ana' } });
  expect(one.squares[9]).toMatchObject({ ok: true, shown: false, photo: { id: 'a9' } });
  expect(one.squares[20]).toMatchObject({ sent: false, ok: false, photo: null });
  expect(JSON.stringify([r, one])).not.toContain('dev-');
  expect((await cards({ id: 'nope' })).status).toBe(404);
});

it('a mark changes the card at once, but never the winners by itself', async () => {
  expect((await mark('a0', true)).status).toBe(200);
  expect((await recentLog(env.DB, 1))[0].what).toMatch(/^Lantern correct: Ana, ./);
  const saved = await getResults(env.DB);
  expect(saved).toMatchObject({ misses: [], top: { aisle: ['x'] }, until: 900 });
  expect(saved.lanterns.most).toEqual({ name: 'Ana', count: 5, total: 24 });
  expect(saved.lanterns.five.map((w) => w.name)).toEqual(['Ben']);
  const { winners } = (await cards()).body;
  expect(winners.next.five.map((w) => w.name)).toEqual(['Ana', 'Ben']);
  expect(winners.next.most).toEqual({ name: 'Cy', count: 3, total: 24 });
  expect((await call(req('GET', '/card?id=a0'))).body.squares[0].counts).toBe(true);
  await mark('a0', false);
  expect((await cards()).body.winners).toBe(null);
  expect((await getResults(env.DB)).misses).toEqual(['a0']);
});

it('uses the new winners, or keeps the old ones until the cards say something else', async () => {
  await mark('a0', true);
  const { key } = (await cards()).body.winners;
  expect((await admin('/admin/act', { action: 'lantern-winners', use: true, key: 'old' })).status).toBe(409);
  await admin('/admin/act', { action: 'lantern-winners', use: false, key });
  expect((await cards()).body.winners).toMatchObject({ key, kept: true }); // still there to change his mind
  expect((await getResults(env.DB)).lanterns.five).toHaveLength(1);
  await mark('b0', false); // now only Ana has a row: a new question
  const w = (await cards()).body.winners;
  expect(w.kept).toBe(false);
  expect(w.next.five.map((x) => x.name)).toEqual(['Ana']);
  await admin('/admin/act', { action: 'lantern-winners', use: true, key: w.key });
  expect((await cards()).body.winners).toBe(null);
  const g = (await call(req('GET', '/gallery?from=0'))).body;
  expect(g.lanterns).toEqual({ most: { name: 'Ben', count: 4, total: 24 }, five: [{ name: 'Ana', rowAt: 104 }] });
  expect(g.cards.find((c) => c.name === 'Ana').prize).toBe(1);
});

it('marks every photo of the square, and two phones at once both count', async () => {
  await lit('c1b', 'Cy', 1, 350);
  await Promise.all([mark('c1', false), mark('c2', false), mark('b1', false)]);
  expect(new Set((await getResults(env.DB)).misses)).toEqual(new Set(['a0', 'c1', 'c1b', 'c2', 'b1']));
  expect((await mark('nope', true)).status).toBe(404);
  expect((await mark('c1', 'yes')).status).toBe(400);
});
