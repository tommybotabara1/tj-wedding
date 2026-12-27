import { test } from 'node:test';
import assert from 'node:assert/strict';

// common.js reads the page's location once, at load.
globalThis.location = { hostname: 'tomyjeyan.com', search: '' };
const { hiddenSection } = await import('../../docs/photos/control/everything.js');

const one = (o = {}) => ({ id: 'a', kind: 'photo', guest: 'Sam', moment: null, copy: 'x', state: 'shown', note: null, ready: true, ...o });
const S = (hidden, n = hidden.length) => ({ hidden, counts: { hidden: n } });

test('each hidden photo or video has a Show again button that sends the show action', () => {
  const h = hiddenSection(S([one(), one({ id: 'v', kind: 'video' })]));
  assert.match(h, /Hidden \(2\)/);
  assert.equal(h.match(/>Show again</g).length, 2);
  assert.match(h, /data-arg="\{&quot;action&quot;:&quot;show&quot;,&quot;entry&quot;:&quot;v&quot;\}"/);
  assert.match(h, />video</);
  assert.doesNotMatch(h, /Held back/);
});

test('a held one says why, escaped; one with no small copy says it can\'t go on the wall yet', () => {
  const h = hiddenSection(S([one({ state: 'held', note: '<b>blurry' }), one({ id: 'n', ready: false })]));
  assert.match(h, /Held back by the check: &lt;b&gt;blurry/);
  assert.match(h, /can&#39;t go on the wall yet/);
});

test('empty, capped, and an older server without the list', () => {
  assert.match(hiddenSection(S([])), /Nothing is hidden/);
  assert.match(hiddenSection(S([one()], 105)), /Hidden \(105\)[\s\S]*newest 1 /);
  assert.equal(hiddenSection({ counts: {} }), '');
});
