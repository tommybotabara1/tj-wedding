import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.location = { hostname: 'tomyjeyan.com', search: '' };
const { renderCards, renderCard, sentAt } = await import('../../docs/photos/control/cards.js');
const { renderLanterns } = await import('../../docs/photos/control/lanterns.js');

const sq = (o = {}) => ({ label: 'Kiss', ask: 'A <kiss>', sent: true, ok: true, ready: true, shown: true, photo: { id: 'p', kind: 'photo', copy: 'https://x/m/p', orig: null }, ...o });
const none = sq({ sent: false, ok: false, photo: null });
const L = { cards: [{ id: 'a', name: '<Ana>', count: 5, wrong: 1, prize: null }, { id: 'b', name: 'Ben', count: 2, wrong: 0, prize: 1 }], winners: null };
const W = { key: 'k', now: { most: { name: 'Di', count: 15 }, five: [{ name: 'Lui' }] }, next: { most: { name: 'Di', count: 15 }, five: [{ name: 'Van' }, { name: 'Lui' }] } };
const S = { screen: { mode: 'wall' }, lanterns: { total: 24, five: [null, null, null, null, null], most: [], closedAt: null, champion: null } };

test('the list: loading, failed, names escaped, wrong only when there are any', () => {
  assert.match(renderCards({ cards: null }), /Loading/);
  assert.match(renderCards({ cards: 'failed' }), /data-do="ck-load"/);
  assert.equal(renderCards({ cards: { cards: [], winners: null } }), '');
  const h = renderCards({ cards: L });
  assert.match(h, /&lt;Ana&gt;[\s\S]*5 correct<em>1 wrong/);
  assert.doesNotMatch(h, /0 wrong|affect the winners/);
});

test('the winners question shows both, new names marked, a missing one as No one', () => {
  const h = renderCards({ cards: { ...L, winners: W } });
  assert.match(h, /<td>Lui<\/td><td class="new">Van</);
  assert.match(h, /<td>No one<\/td><td class="new">Lui</);
  assert.match(h, /<td>Di, 15<\/td><td>Di, 15</);
  assert.match(h, /data-arg="use"[\s\S]*data-arg="keep"/);
  const kept = { cards: { ...L, winners: { ...W, kept: true } } };
  assert.match(renderCards(kept), /You kept the winners[\s\S]*data-do="ck-ask"/);
  assert.match(renderCards({ ...kept, ask: true }), /data-arg="use"/);
});

test('a card counts its marks and only photos can be tapped', () => {
  const ck = { id: 'a', name: 'Ana', at: null, squares: [sq(), sq({ ok: false }), none, { free: true }] };
  assert.deepEqual(sentAt(ck), [0, 1]);
  const h = renderCard({ ck });
  assert.match(h, /1 correct, 1 wrong/);
  assert.equal((h.match(/data-do="ck-sq"/g) || []).length, 2);
  assert.match(renderCard({ ck: { id: 'a', name: 'Ana', squares: null, at: null } }), /Loading/);
});

test('one photo: what was asked, which button is on, and Next skips empty squares', () => {
  const ck = { id: 'a', name: 'Ana', at: 0, squares: [sq({ shown: false }), none, sq({ ok: false, photo: { id: 'v', kind: 'video', copy: 'https://x/m/v', orig: 'https://x/m/vo' } })] };
  const h = renderCard({ ck });
  assert.match(h, /A &lt;kiss&gt;/);
  assert.match(h, /1 of 2 photos/);
  assert.match(h, /data-arg="0\|1"[^>]*aria-pressed="true"/);
  assert.match(h, /Guests can&#39;t see|Guests can't see/);
  assert.match(h, /data-arg="2" data-k="sq-next"/);
  const v = renderCard({ ck: { ...ck, at: 2 } });
  assert.match(v, /<video controls/);
  assert.match(v, /Marked wrong now/);
  assert.match(v, /data-k="sq-next" disabled/);
});

test('once there are cards, the wedding night controls are put away until asked for', () => {
  assert.doesNotMatch(renderLanterns(S, { cards: L, night: false }), /On the big screen/);
  assert.match(renderLanterns(S, { cards: L, night: true }), /count every photo[\s\S]*On the big screen/);
  assert.match(renderLanterns(S, { cards: { cards: [], winners: null } }), /On the big screen/);
});

test('no row alert once the winners are final', async () => {
  const { waitingRows } = await import('../../docs/photos/control/lanterns.js');
  const five = [{ card: 'c', name: 'Ana', given: false, line: [0, 1, 2, 3, 4], rowAt: 1 }];
  assert.equal(waitingRows({ lanterns: { five } }).length, 1);
  assert.equal(waitingRows({ lanterns: { five, final: true } }).length, 0);
});
