/* The control page's Photos tab: every hidden photo, and changing a moment's
   photos while its voting stays open. */
import { describe, it, expect, beforeEach } from 'vitest';
import { env } from 'cloudflare:workers';
import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { handle } from '../src/index.js';
import { createEntry, getEntry, getMoment, updateMoment, castVote, recentLog } from '../src/store.js';
import { fakeGoogle, svcFor, req, resetDb } from './helpers.js';

const NOW = Date.UTC(2026, 11, 28, 8, 0, 0);
const ADMIN = 'test admin';
let svc, seq;

async function call(request) {
  const ctx = createExecutionContext();
  const res = await handle(request, env, ctx, svc);
  await waitOnExecutionContext(ctx);
  return res;
}
async function mk(id, over = {}) {
  await createEntry(env.DB, {
    id, device: 'dev-' + id, guest: 'Guest ' + id, moment: 'aisle', kind: 'photo', mime: 'image/jpeg',
    drive_id: 'drive-' + id, copy_id: 'copy-' + id, check_state: 'shown', fit: 7, quality: 6,
    created_at: NOW - 1000000 + (seq++), ...over,
  });
}
const act = (body) => call(req('POST', '/admin/act', { json: { by: 'Maya', ...body }, admin: ADMIN }));
const list = async (body) => {
  const r = await call(req('POST', '/admin/photos', { json: body, admin: ADMIN, password: null }));
  return { status: r.status, ...(await r.json()) };
};
const ids = (r) => r.photos.map((p) => p.id);
const voting = (shortlist) => updateMoment(env.DB, 'aisle', { phase: 'voting', shortlist });

beforeEach(async () => { await resetDb(); seq = 0; svc = svcFor({ google: fakeGoogle(), now: NOW }); });

describe('photo lists', () => {
  it('needs the control password', async () => {
    expect((await call(req('POST', '/admin/photos', { json: { list: 'hidden' } }))).status).toBe(403);
  });

  it('hidden: held, unchecked and operator-hidden, however old; not shown, removed or just sent', async () => {
    await mk('held', { check_state: 'held', note: 'A rude sign', square: 8, created_at: NOW - 9e8 });
    await mk('mine', { operator: 'hidden' });
    await mk('err', { check_state: 'error' });
    await mk('ok');
    await mk('shown', { check_state: 'held', operator: 'shown' });
    await mk('gone', { check_state: 'held', removed_at: NOW });
    await mk('fresh', { check_state: 'pending', created_at: NOW - 1000 });
    await env.DB.batch(Array.from({ length: 305 }, (_, i) => env.DB.prepare(
      "INSERT INTO entries (id, device, kind, drive_id, copy_id, check_state, created_at) VALUES (?, 'd', 'photo', 'x', 'y', 'shown', ?)").bind('n' + i, NOW - 5000)));
    const r = await list({ list: 'hidden' });
    expect(ids(r)).toEqual(['err', 'mine', 'held']);
    expect(r.shown.map((p) => p.id)).toEqual(['shown']);
    expect(r.photos[2]).toMatchObject({ state: 'held', hidden: false, note: 'A rude sign', ready: true });
    expect(r.photos[2].square).toEqual({ label: expect.any(String), ask: expect.any(String) });
    expect(r.photos[1]).toMatchObject({ hidden: true, square: null });
    const st = await (await call(req('GET', '/admin/state', { admin: ADMIN, password: null }))).json();
    expect(st.counts).toMatchObject({ waiting: 2, hidden: 1 }); // together, the number on the tab
    expect(st.waiting.map((w) => w.id)).toEqual(['err', 'held']);
  });

  it('moment: what is up for the vote with its votes, then the rest sent for it, best first', async () => {
    await mk('a'); await mk('b', { fit: 9 }); await mk('c', { fit: 1 }); await mk('d', { fit: 8, device: 'dev-a' });
    await mk('h', { check_state: 'held' }); await mk('other', { moment: 'groufie' }); await mk('nocopy', { copy_id: null });
    await voting(['c', 'a']);
    await castVote(env.DB, { moment: 'aisle', device: 'v1', entry: 'a', now: NOW });
    const r = await list({ list: 'moment', moment: 'aisle' });
    expect(r.was).toEqual(['c', 'a']);
    expect(r.current.map((p) => [p.id, p.votes])).toEqual([['c', 0], ['a', 1]]);
    expect(ids(r)).toEqual(['b', 'd']);
    // The page can tell two photos share a phone, but never gets the phone's id.
    expect(r.photos[1].phone).toBe(r.current[1].phone);
    expect(r.photos[0].phone).not.toBe(r.current[1].phone);
    expect(JSON.stringify(r)).not.toContain('dev-');
    expect((await list({ list: 'moment', moment: 'nope' })).status).toBe(400);
  });

  it('sent: for each open vote, what was sent but is not in it, newest first, the late ones marked new', async () => {
    const late = Date.UTC(2026, 11, 30, 3, 8);
    svc = svcFor({ google: fakeGoogle(), now: late + 3600_000 });
    const day = { created_at: Date.UTC(2026, 11, 27, 9) };
    await mk('a', day); await mk('b', { ...day, fit: 1 }); await mk('c', { created_at: day.created_at + 1, device: 'dev-a' });
    await mk('late', { created_at: late }); await mk('h', { check_state: 'held' }); await mk('nocopy', { copy_id: null });
    await mk('g', { moment: 'groufie' });
    await voting(['a']);
    const r = await call(req('POST', '/admin/photos', { json: { list: 'sent' }, admin: ADMIN, password: null }));
    const { moments } = await r.json();
    expect(Object.keys(moments)).toEqual(['aisle']);
    const { phones, photos } = moments.aisle;
    expect(photos.map((p) => [p.id, p.fresh])).toEqual([['late', true], ['c', false], ['b', false]]);
    expect(photos[0].at).toBe(late);
    expect(phones.a).toBe(photos[1].phone);
    expect(JSON.stringify(moments)).not.toContain('dev-');
    svc = svcFor({ google: fakeGoogle(), now: late + 4 * 864e5 });
    expect((await (await call(req('POST', '/admin/photos', { json: { list: 'sent' }, admin: ADMIN, password: null }))).json()).moments.aisle.photos[0].fresh).toBe(false);
  });

  it('all: everything guests can see, newest first, a page at a time', async () => {
    for (let i = 0; i < 65; i++) await mk('p' + i);
    await mk('h', { check_state: 'held' });
    const one = await list({ list: 'all' });
    expect(one.photos).toHaveLength(60);
    expect(one.photos[0].id).toBe('p64');
    expect(one.next).toBe(60);
    const two = await list({ list: 'all', from: one.next });
    expect(two.photos).toHaveLength(5);
    expect(two.next).toBe(null);
    expect((await list({ list: 'what' })).status).toBe(400);
  });
});

describe('edit-voting', () => {
  const edit = (shortlist, was, more) => act({ action: 'edit-voting', moment: 'aisle', shortlist, was, ...more });

  it('swaps photos, keeps voting open and keeps the votes of those that stay', async () => {
    await mk('a'); await mk('b'); await mk('c');
    await voting(['a', 'b']);
    await castVote(env.DB, { moment: 'aisle', device: 'v1', entry: 'a', now: NOW });
    await castVote(env.DB, { moment: 'aisle', device: 'v2', entry: 'b', now: NOW });
    const res = await edit(['b', 'c'], ['a', 'b']);
    expect(res.status).toBe(200);
    const m = (await res.json()).moments.find((x) => x.id === 'aisle');
    expect(m.phase).toBe('voting');
    expect(m.shortlistIds).toEqual(['b', 'c']);
    expect(m.shortlist.map((x) => [x.id, x.n, x.votes])).toEqual([['b', 1, 1], ['c', 2, 0]]);
    expect(m.tally.total).toBe(1);
    expect((await recentLog(env.DB, 1))[0].what).toMatch(/^Voting photos: .+ \(1 added, 1 removed\)$/);
    // Whoever voted for the one taken out can vote again.
    const v = await call(req('POST', '/vote', { json: { moment: 'aisle', device: 'v1', entry: 'c' } }));
    expect(v.status).toBe(200);
  });

  it('refuses when voting is not open, or someone changed the photos first', async () => {
    await mk('a'); await mk('b');
    expect((await edit(['a'], [])).status).toBe(409);
    await voting(['a']);
    expect((await edit(['b'], ['b'])).status).toBe(409);
    expect((await edit(['b'])).status).toBe(400);
    const both = await Promise.all([edit(['a', 'b'], ['a']), edit(['b'], ['a'])]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it('takes more than five, but no repeats, one per phone, with a picture', async () => {
    for (const x of ['a', 'b', 'c', 'd', 'e', 'f']) await mk(x);
    await mk('a2', { device: 'dev-a' }); await mk('nocopy', { copy_id: null });
    await voting(['a']);
    for (const bad of [[], ['a', 'a'], ['a', 'zz'], ['a', 'a2'], ['a', 'nocopy']]) {
      expect((await edit(bad, ['a'])).status).toBe(400);
    }
    expect((await getMoment(env.DB, 'aisle')).shortlist).toEqual(['a']);
    const six = ['a', 'b', 'c', 'd', 'e', 'f'];
    expect((await edit(six, ['a'])).status).toBe(200);
    expect((await call(req('POST', '/vote', { json: { moment: 'aisle', device: 'v9', entry: 'f' } }))).status).toBe(200);
  });

  it('a hidden photo needs an explicit show, and stays hidden if the change is refused', async () => {
    await mk('a'); await mk('h', { check_state: 'held' }); await mk('m', { operator: 'hidden' });
    await voting(['a']);
    const no = await edit(['a', 'h'], ['a']);
    expect(no.status).toBe(400);
    expect((await no.json()).error).toBe('not-eligible');
    expect((await edit(['a', 'h'], ['x'], { show: ['h'] })).status).toBe(409);
    expect((await getEntry(env.DB, 'h')).operator).toBe(null);
    expect((await edit(['a', 'h', 'm'], ['a'], { show: ['h', 'm'] })).status).toBe(200);
    expect((await getEntry(env.DB, 'h')).operator).toBe('shown');
    expect((await getEntry(env.DB, 'm')).operator).toBe('shown');
    expect((await getMoment(env.DB, 'aisle')).shortlist).toEqual(['a', 'h', 'm']);
  });
});
