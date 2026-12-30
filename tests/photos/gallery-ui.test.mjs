import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shownName, clockTime, thumbUrl, addNew, step, topBoard, handful, prizeText, places, inAlbum, downloadUrl, linkOver, fitLines } from '../../docs/photos/lib/gallery-ui.js';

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

test('topBoard: a moment being voted on shows its shortlist, with tidy names, and keeps it once closed; others the saved top', () => {
  const top = [{ id: 'a', title: 'A', items: [{ id: '1', guest: 'Ana Cruz' }, { id: '2', guest: 'Ben' }] }, { id: 'b', title: 'B', items: [{ id: '3', guest: 'Cy' }] }];
  const moments = [
    { id: 'a', title: 'A', phase: 'voting', accepting: true, myVote: '1', shortlist: [{ id: '1', guest: 'CRUZ, ana', n: 2 }] },
    { id: 'b', title: 'B', phase: 'closed', myVote: '3', shortlist: [{ id: '9', guest: 'Z', n: 1 }] },
    { id: 'c', title: 'C', phase: 'entries', myVote: null },
  ];
  assert.deepEqual(topBoard(top, moments), [
    { id: 'a', title: 'A', voting: true, ended: false, accepting: true, myVote: '1', winner: null, items: [{ id: '1', guest: 'Ana Cruz', n: 2 }] },
    { id: 'b', title: 'B', voting: false, ended: true, accepting: false, myVote: '3', winner: null, items: [{ id: '9', guest: 'Z', n: 1 }] },
  ]);
  assert.deepEqual(topBoard(top, [{ id: 'b', title: 'B', phase: 'entries' }])[0], { id: 'b', title: 'B', voting: false, ended: false, accepting: false, myVote: null, winner: null, items: [{ id: '3', guest: 'Cy', n: 1 }] });
  assert.equal(topBoard(top, []).length, 2); // the contest answer hasn't come yet
});

test('topBoard: a winner shows only once its voting closed, and only if it is still in the vote', () => {
  const m = (o) => topBoard([], [{ id: 'a', title: 'A', phase: 'revealed', shortlist: [{ id: '1', n: 1 }, { id: '2', n: 2 }], winner: { id: '2' }, ...o }])[0].winner;
  assert.equal(m().id, '2');
  assert.equal(m({ winner: null }), null);
  assert.equal(m({ winner: { id: '9' } }), null);
  assert.equal(m({ phase: 'closed', winner: null }), null);
});

test('handful: guests\' photos only, one per guest first, never the AI picture', () => {
  const p = (id, guest, kind = 'photo') => ({ id, guest, kind });
  const all = [p('1', 'Ana'), p('2', 'ana '), p('3', 'Ben'), p('4', 'Photo booth'), p('5', 'Cy', 'video'), p('F0IaZuLzTRV4', 'Dee'), p('6', '')];
  for (let k = 0; k < 20; k++) {
    const three = handful(all, 3, Math.random).map((x) => x.id);
    assert.ok(three.includes('3') && three.includes('6') && (three.includes('1') || three.includes('2')));
    assert.deepEqual(handful(all, 9, Math.random).map((x) => x.id).sort(), ['1', '2', '3', '6']);
  }
  assert.deepEqual(handful([], 6, Math.random), []);
});

test('prizeText names a prize, and places are shared on a tie', () => {
  assert.deepEqual(['most', 1, 5, null].map(prizeText), ['Most lanterns prize', '1st to light a row', '5th to light a row', '']);
  assert.deepEqual(places([{ count: 20 }, { count: 15 }, { count: 15 }, { count: 3 }]), [1, 2, 2, 4]);
});

test('inAlbum: everything, one kind, or the photo booth', () => {
  const list = [{ kind: 'photo', guest: 'Ana' }, { kind: 'video', guest: 'Photo booth' }, { kind: 'photo', guest: 'Photo booth' }];
  const n = (kind) => list.filter((it) => inAlbum(it, kind)).length;
  assert.deepEqual([n(''), n('photo'), n('video'), n('booth')], [3, 2, 1, 2]);
});

test('download links: the same link plus dl, and one past its life is over', () => {
  const link = 'https://upload.test/m/a/copy?e=1000&s=x';
  assert.equal(downloadUrl(link), link + '&dl=1');
  assert.deepEqual([linkOver(link, 999999), linkOver(link, 1000000)], [false, true]);
});

test('fitLines breaks at spaces and never loses a word', () => {
  const fits = (t) => t.length <= 10;
  assert.deepEqual(fitLines('Father & daughter', fits), ['Father &', 'daughter']);
  assert.deepEqual(fitLines('Extraordinarily long', fits), ['Extraordinarily', 'long']);
});
