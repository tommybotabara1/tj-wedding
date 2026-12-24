import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.location = { hostname: 'tomyjeyan.com', search: '' };
const { renderLanterns, rowAlert, rowCheck, rowKey } = await import('../../docs/photos/control/lanterns.js');

const L = (o = {}) => ({ total: 24, closedAt: null, champion: null, five: [{ card: 'a|ana', name: 'Ana', rowAt: 1, count: 5, given: false }, null, null, null, null], most: [{ card: 'b|ben', name: '<Ben>', count: 9 }], ...o });
const view = (l, ui = {}) => renderLanterns({ screen: { mode: 'wall' }, lanterns: l }, { confirm: null, lphotos: '', lshots: null, ...ui });

test('open game: give prize and close, no reveal', () => {
  const h = view(L());
  assert.match(h, /Give prize/);
  assert.match(h, /Close the game/);
  assert.doesNotMatch(h, /Reveal the most/);
  assert.equal((h.match(/Still open/g) || []).length, 4);
  assert.match(h, /&lt;Ben&gt;/);
});
test('closed: the name for the host and the reveal; revealed: the winner', () => {
  assert.match(view(L({ closedAt: 5 })), /Give the host this name: <b>&lt;Ben&gt;<\/b>[\s\S]*Reveal the most lanterns/);
  const done = view(L({ closedAt: 5, champion: { name: 'Ben', count: 9 } }));
  assert.match(done, /Winner: Ben, 9 of 24/);
  assert.doesNotMatch(done, /Reveal the most/);
});
test('an older server without the leaderboard does not break the page', () => {
  assert.match(renderLanterns({ screen: { mode: 'wall' } }, {}), /isn't on the server yet/);
});

const row = (name, o = {}) => ({ card: name.toLowerCase(), name, rowAt: 1, count: 5, given: false, line: [0, 1, 2, 3, 4], ...o });
const st = (five, screen = { mode: 'wall' }) => ({ screen, lanterns: L({ five: [...five, null, null, null, null, null].slice(0, 5) }) });
const ui = (o = {}) => ({ confirm: null, check: '', cshots: null, bad: false, later: {}, ...o });
const shots = [0, 1, 2, 3, 4].map((square) => ({ square, id: 'p' + square, kind: 'photo', ready: square !== 4, copy: 'https://x/m/' + square }));

test('row alert: the first row waiting, how many more, and Later skips to the next', () => {
  const s = st([row('<Ana>'), row('Ben')]);
  assert.match(rowAlert(s, ui()), /&lt;Ana&gt; lit a row![\s\S]*Number 1 of 5 · 1 more waiting/);
  assert.match(rowAlert(s, ui({ later: { [rowKey(row('<Ana>'))]: true } })), /Ben lit a row![\s\S]*Number 2 of 5</);
  assert.equal(rowAlert(st([row('Ana', { given: true })]), ui()), '');
  assert.equal(rowAlert(st([row('Ana', { line: undefined })]), ui()), ''); // an older server
  assert.match(rowAlert(st([row('Ana'), row('Ben')], { mode: 'lanterns-check', card: 'ben' }), ui()), /Ben is on the big screen/);
});
test('row check: show it first, then confirm; a mismatch offers Remove for each photo', () => {
  const s = st([row('Ana')]);
  const a = rowCheck(s, ui({ check: 'ana', cshots: shots }));
  assert.match(a, /Show on big screen/);
  assert.doesNotMatch(a, /Confirm and give prize|>Remove</);
  assert.equal((a.match(/<li>/g) || []).length, 5);
  assert.match(a, /No preview/);
  const b = rowCheck(st([row('Ana')], { mode: 'lanterns-check', card: 'ana' }), ui({ check: 'ana', cshots: shots }));
  assert.match(b, /Did everyone agree\?[\s\S]*Confirm and give prize/);
  assert.equal((rowCheck(s, ui({ check: 'ana', cshots: shots, bad: true })).match(/>Remove</g) || []).length, 5);
  assert.equal(rowCheck(s, ui({ check: 'gone' })), '');
});
