import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { slideFor, videoFor, videoTime, videoMoved } from '../src/view.js';
const window = {};
new Function('window', readFileSync(new URL('../../../docs/show-r8m3/cues.js', import.meta.url), 'utf8'))(window);
const CUES = window.TJ_CUES, at = (id) => CUES.findIndex((c) => c.id === id);

test('every cue lands on its own slide', () => {
  CUES.forEach((c, i) => {
    const s = slideFor({ i, step: 0 });
    if (['title', 'names', 'video', 'qr'].includes(c.kind)) assert.equal(s.t, c.title, c.id);
    else if (c.kind === 'photowall') assert.equal(s.k, 'wall');
    else if (c.kind !== 'lyrics') assert.deepEqual(s, { k: 'mono' }, c.id);
  });
});
test('the civil wedding reveal is the plain logo, the same as the slides around it', () => {
  const s = slideFor({ i: at('reveal'), step: 0 });
  assert.deepEqual(s, { k: 'mono' });
  assert.deepEqual(s, slideFor({ i: at('entrance'), step: 0 }));
  assert.equal(videoFor({ state: { i: at('reveal') }, video: { id: 'reveal', t: 3 } }, s), null);
});
test('black, logo, photo wall and unknown cues', () => {
  assert.deepEqual(slideFor({ i: at('toast'), black: true }), { k: 'mono' });
  assert.deepEqual(slideFor({ i: at('toast'), mono: true }), { k: 'mono' });
  assert.deepEqual(slideFor({ i: at('toast'), view: 'wall' }), { k: 'wall' });
  assert.deepEqual(slideFor({ i: 999 }), { k: 'mono' });
  assert.deepEqual(slideFor(null), { k: 'mono' });
});
test('lyrics: one verse per step, no singer tags', () => {
  const i = at('lyrics-elyou');
  assert.equal(slideFor({ i, step: 0 }).k, 'title');
  for (let step = 1; slideFor({ i, step }).lines.length; step++) for (const l of slideFor({ i, step }).lines) assert.doesNotMatch(l, /^([JTB]:|#)/);
  assert.ok(slideFor({ i, step: 5 }).lines.length > 1);
});
test('the video clock', () => {
  const i = at('lovestory'), slide = slideFor({ i }), snap = (t, seenAt, paused) => ({ state: { i }, seenAt, video: { id: 'lovestory', t, d: 180, paused } });
  const a = videoFor(snap(10, 1000), slide);
  assert.equal(videoTime(a, 3000), 12);
  assert.equal(videoMoved(a, videoFor(snap(12.1, 3000), slide)), false);
  assert.equal(videoMoved(a, videoFor(snap(60, 3000), slide)), true);
  assert.equal(videoMoved(a, videoFor(snap(12, 3000, true), slide)), true);
  assert.equal(videoFor(snap(5, 1), slideFor({ i: at('sde') })), null);
});
