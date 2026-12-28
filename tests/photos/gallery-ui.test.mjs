import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shownName, clockTime, thumbUrl, addNew, step } from '../../docs/photos/lib/gallery-ui.js';

test('a blank name reads "A guest"', () => {
  assert.equal(shownName('  '), 'A guest');
  assert.equal(shownName(null), 'A guest');
  assert.equal(shownName(' Mae '), 'Mae');
});
test('clockTime is Philippine time', () => {
  assert.equal(clockTime(Date.UTC(2026, 11, 27, 10, 24)), '6:24 PM');
  assert.equal(clockTime(Date.UTC(2026, 11, 27, 16, 5)), '12:05 AM');
  assert.equal(clockTime(Date.UTC(2026, 11, 27, 4, 0)), '12:00 PM');
});
test('thumbUrl keeps the link and its signature', () => {
  assert.equal(thumbUrl('https://u.test/m/copy1/copy?e=1&s=2'), 'https://u.test/m/copy1/thumb?e=1&s=2');
});
test('addNew skips what an earlier page already had', () => {
  assert.deepEqual(addNew([{ id: 'a' }, { id: 'b' }], [{ id: 'b' }, { id: 'c' }]), [{ id: 'c' }]);
});
test('step stops at both ends', () => {
  assert.equal(step(0, -1, 5), 0);
  assert.equal(step(4, 1, 5), 4);
  assert.equal(step(2, 1, 5), 3);
});
