import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deviceId } from '../../docs/photos/lib/contest-ui.js';
import { MOMENT_ICONS, momentIcon } from '../../docs/photos/lib/moment-icons.js';

function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } };
}

test('every moment in the Worker has its own icon; others get the sparkles', () => {
  const sql = readFileSync(new URL('../../workers/photo-upload/migrations/0001_contest.sql', import.meta.url), 'utf8');
  const ids = [...sql.matchAll(/\('([a-z-]+)',\s*\d+\s*,/g)].map((m) => m[1]);
  assert.deepEqual(ids.sort(), Object.keys(MOMENT_ICONS).sort());
  for (const id of ids) assert.match(momentIcon(id), /^<svg [^>]*aria-hidden="true"/);
  assert.equal(momentIcon('nope'), MOMENT_ICONS.entrance);
  assert.equal(momentIcon('__proto__'), MOMENT_ICONS.entrance);
});

test('deviceId is 16 hex chars and stable', () => {
  const s = fakeStorage();
  const a = deviceId(s);
  assert.match(a, /^[0-9a-f]{16}$/);
  assert.equal(deviceId(s), a);
  assert.equal(s.getItem('tj-photos-device'), a);
});
test('deviceId reuses a stored good value, replaces a bad one', () => {
  const s = fakeStorage();
  s.setItem('tj-photos-device', '0123456789abcdef');
  assert.equal(deviceId(s), '0123456789abcdef');
  s.setItem('tj-photos-device', 'junk');
  assert.match(deviceId(s), /^[0-9a-f]{16}$/);
});
test('deviceId works with an injected rand', () => {
  const rand = (a) => { a.fill(255); return a; };
  assert.equal(deviceId(fakeStorage(), rand), 'ffffffffffffffff');
});
