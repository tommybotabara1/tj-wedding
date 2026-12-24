import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.location = { hostname: 'tomyjeyan.com', search: '' };
const { renderLanterns } = await import('../../docs/photos/control/lanterns.js');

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
