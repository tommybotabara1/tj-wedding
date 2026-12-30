import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.location = { hostname: 'tomyjeyan.com', search: '' };
const { reason, renderPhotos, renderBig, renderPicker, nextIds, blockOf, undoBlock, photosState, twinOf, sentAt, outcome, renderClose, closable } = await import('../../docs/photos/control/photos.js');

const P = (id, o = {}) => ({ id, kind: 'photo', guest: 'G ' + id, moment: null, copy: 'https://x/m/' + id, orig: null, state: 'shown', hidden: false, note: null, ready: true, phone: 'ph-' + id, square: null, ...o });
const S = (o = {}) => ({ settings: {}, log: [], counts: { waiting: 2, hidden: 1 }, lanterns: null, screen: {},
  moments: [{ id: 'aisle', title: 'Aisle', phase: 'voting', shortlist: [{ ...P('a'), n: 1, votes: 2 }, { ...P('b'), n: 2, votes: 1 }], shortlistIds: ['a', 'b'] }, { id: 'g', title: 'Groufie', phase: 'closed', shortlist: [] }], ...o });
const UI = (o = {}) => ({ part: 'hidden', gone: null, shown: [], sent: {}, big: '', edit: null, pick: null, ...o });
const edit = (o = {}) => ({ moment: 'aisle', was: ['a', 'b'], items: S().moments[0].shortlist, out: [], add: [], ...o });
const pick = (o = {}) => ({ moment: 'aisle', tab: 'moment', lists: { moment: [P('c')] }, loading: {}, next: 0, phones: { a: 'ph-a', b: 'ph-b' }, sel: [], ...o });

test('says why a photo is hidden', () => {
  assert.equal(reason(P('x', { hidden: true, state: 'held' })), 'Hidden by you');
  assert.equal(reason(P('x', { state: 'held', note: 'An offensive gesture.' })), 'Hand sign looked rude');
  assert.equal(reason(P('x', { state: 'held', note: 'Extremely blurry' })), 'Too blurry');
  assert.equal(reason(P('x', { state: 'held' })), 'Held back by the check');
  assert.equal(reason(P('x', { state: 'error' })), 'The check failed');
  assert.equal(reason(P('x', { state: 'pending' })), 'Not checked yet');
});

test('hidden list: the number, names escaped, and what was shown by hand can be hidden again', () => {
  assert.match(renderPhotos(S(), UI()), /Hidden \(3\)[\s\S]*Loading/);
  const h = renderPhotos(S(), UI({ gone: [P('x', { state: 'held', guest: '<i>' })], shown: [P('y')] }));
  assert.match(h, /Hidden \(1\)/);
  assert.match(h, /&lt;i&gt;/);
  assert.match(h, /data-do="ph-show" data-arg="x"/);
  assert.match(h, /data-do="ph-hide" data-arg="y"/);
  assert.match(renderPhotos(S(), UI({ gone: [] })), /Nothing is hidden/);
  assert.match(renderPhotos(S(), UI({ gone: 'failed' })), /Try again/);
});

test('the big view plays a video, says where it was sent, and steps through the list', () => {
  const ui = UI({ gone: [P('x', { state: 'held', note: 'a gesture', square: { label: 'Your selfie' } }), P('v', { kind: 'video', orig: 'https://x/m/v-orig', state: 'error' })], shown: [P('y')], big: 'x' });
  const h = renderBig(ui);
  assert.match(h, /1 of 3[\s\S]*Your selfie[\s\S]*a gesture[\s\S]*lantern card/);
  assert.match(h, /data-arg="v" data-k="big-next"/);
  assert.match(renderBig({ ...ui, big: 'v' }), /<video controls/);
  assert.match(renderBig({ ...ui, big: 'y' }), /Guests can see this one[\s\S]*Hide again/);
  assert.match(renderBig({ ...ui, big: 'gone' }), /not in the list/);
});

test('one shown by hand with no picture yet never claims guests can see it', () => {
  const ui = UI({ gone: [P('h', { ready: false, state: 'pending' })], shown: [P('y', { ready: false })] });
  assert.match(renderPhotos(S(), ui), /guests can(&#39;|')t see it/);
  assert.match(renderBig({ ...ui, big: 'y' }), /guests can(&#39;|')t see it/);
  assert.doesNotMatch(renderBig({ ...ui, big: 'y' }), /Guests can see this one/);
  assert.match(renderBig({ ...ui, big: 'h' }), /once its preview picture is ready/);
});

test('voting: numbers follow what will be saved, and lost votes are said out loud', () => {
  const plain = renderPhotos(S(), UI({ part: 'vote' }));
  assert.match(plain, /2 votes[\s\S]*1 vote</);
  assert.match(plain, /Not open for voting: Groufie/);
  assert.doesNotMatch(plain, /Save changes/);
  const e = edit({ out: ['a'], add: [P('c', { off: true })] });
  assert.deepEqual(nextIds(e), ['b', 'c']);
  const h = renderPhotos(S(), UI({ part: 'vote', edit: e }));
  assert.match(h, /Will be removed/);
  assert.match(h, /will show in the gallery/);
  assert.match(h, /1 added, 1 removed[\s\S]*2 votes on what you removed will stop counting/);
});

test('the last photo of a vote can\'t be removed, and there is no limit of five', () => {
  assert.match(renderPhotos(S(), UI({ part: 'vote', edit: edit({ out: ['a'] }) })), /data-arg="aisle\|b"[^>]* disabled/);
  const h = renderPhotos(S(), UI({ part: 'vote', edit: edit({ add: ['c', 'd', 'e', 'f', 'h'].map((x) => P(x)) }) }));
  assert.match(h, /In the vote \(7\)/);
  assert.doesNotMatch(h, /data-do="pk-open"[^>]* disabled/);
});

test('picking: one per phone, no repeats, as many as you like', () => {
  const ui = (o, e) => UI({ edit: edit(e), pick: pick(o) });
  assert.equal(blockOf(ui(), P('c')), '');
  assert.equal(blockOf(ui(), P('a')), 'Already in');
  assert.equal(blockOf(ui({}, { out: ['a'] }), P('a')), 'Tap Undo to put it back');
  assert.equal(blockOf(ui(), P('c', { phone: 'ph-b' })), 'Same phone as photo 2');
  assert.equal(blockOf(ui({}, { out: ['b'] }), P('c', { phone: 'ph-b' })), ''); // its photo is going, so its phone is free
  assert.equal(blockOf(ui({}, { add: [P('d')] }), P('c', { phone: 'ph-d' })), 'Same phone as photo 3');
  assert.equal(blockOf(ui({ sel: [P('d')] }), P('c', { phone: 'ph-d' })), 'Same phone as one you picked');
  assert.equal(blockOf(ui({ sel: [P('d'), P('e'), P('f'), P('g')] }), P('c')), '');
  assert.equal(blockOf(ui(), P('c', { ready: false })), 'No preview yet');
});

test('undoing a removal can\'t break the limits', () => {
  assert.equal(undoBlock(edit({ out: ['a'] }), 'a'), '');
  assert.equal(undoBlock(edit({ out: ['a'], add: [P('c'), P('d'), P('e'), P('f')] }), 'a'), '');
  assert.match(undoBlock(edit({ out: ['a'], add: [P('c', { phone: 'ph-a' })], phones: { a: 'ph-a' } }), 'a'), /same phone/);
  assert.equal(undoBlock(edit({ add: [P('c')] }), 'c'), ''); // taking back a new one is always fine
});

test('entries outside the vote: the new ones are counted, and one from a phone already in it waits', () => {
  const at = new Date(2026, 11, 30, 11, 8).getTime();
  const sent = { aisle: { phones: { a: 'ph-a', b: 'ph-b' }, photos: [P('c', { at, fresh: true, guest: '<i>' }), P('d', { at, phone: 'ph-b' }), P('a', { at })] } };
  const m = S().moments[0];
  const h = renderPhotos(S(), UI({ part: 'vote', sent }));
  assert.match(h, /Voting \(1 new\)[\s\S]*1 new entry is not in the vote yet[\s\S]*In the vote \(2\)[\s\S]*Sent, not in the vote \(2\)/);
  assert.match(h, /&lt;i&gt;/);
  assert.match(h, /data-do="vt-add" data-arg="aisle\|c"[^>]*>Add/);
  assert.doesNotMatch(h, /data-arg="aisle\|c"[^>]* disabled/);
  assert.match(h, /Same phone as photo 2[\s\S]*data-arg="aisle\|d"[^>]* disabled/);
  // Taking out its twin frees the phone; one waiting for Save is not listed twice.
  assert.equal(twinOf(m, UI({ sent, edit: edit({ out: ['b'] }) }), sent.aisle.photos[1]), 0);
  assert.equal(twinOf(m, UI({ sent, edit: edit({ add: [P('x', { phone: 'ph-c' })] }) }), sent.aisle.photos[0]), 3);
  assert.match(renderPhotos(S(), UI({ part: 'vote', sent, edit: edit({ add: [sent.aisle.photos[0]] }) })), /Sent, not in the vote \(1\)/);
  assert.match(renderPhotos(S(), UI({ part: 'vote', sent: null })), /Loading what else/);
  assert.match(renderPhotos(S(), UI({ part: 'vote', sent: 'failed' })), /load-sent/);
  assert.match(renderPhotos(S(), UI({ part: 'vote' })), /Every entry sent/);
  assert.equal(sentAt(at, at + 1000), 'Today, 11:08 AM');
  assert.equal(sentAt(at, at + 2 * 864e5), 'Dec 30, 11:08 AM');
});

test('the picker warns that a hidden photo goes up in the gallery too', () => {
  const c = P('c', { off: true });
  const h = renderPicker(S(), UI({ edit: edit(), pick: pick({ tab: 'hidden', lists: { moment: [], hidden: [c] }, sel: [c] }) }));
  assert.match(h, /aria-pressed="true"/);
  assert.match(h, /hidden photo will also show in the gallery/);
  assert.match(h, /Add 1 photo/);
  // Phones aren't known yet: nothing can be picked.
  assert.match(renderPicker(S(), UI({ edit: edit(), pick: pick({ tab: 'all', lists: { all: [P('z')] }, loading: { moment: true } }) })), /data-arg="z"[^>]* disabled/);
});

test('a poll never redraws a big photo or the picker', () => {
  assert.equal(photosState(S(), UI({ big: 'x' })), null);
  assert.equal(photosState(S(), UI({ pick: pick() })), null);
  assert.notEqual(photosState(S(), UI()), null);
});

const V = (o = {}) => ({ id: 'aisle', title: 'Aisle', phase: 'voting', shortlist: [{ ...P('a'), n: 1, votes: 2 }, { ...P('b'), n: 2, votes: 1 }, { ...P('c'), n: 3, votes: 2 }], shortlistIds: ['a', 'b', 'c'], tally: { total: 5, leaders: ['a'] }, ...o });

test('outcome: a clear lead wins, a tie or no votes waits for a pick from the right photos', () => {
  assert.equal(outcome(V(), {}).id, 'a');
  assert.equal(outcome(V(), { aisle: 'b' }).id, 'a');
  const tie = V({ tally: { total: 4, leaders: ['a', 'c'] } });
  assert.deepEqual([outcome(tie, {}).id, outcome(tie, { aisle: 'c' }).id, outcome(tie, { aisle: 'b' }).id], ['', 'c', '']);
  const none = V({ tally: { total: 0, leaders: [] } });
  assert.deepEqual([outcome(none, {}).pool.length, outcome(none, {}).id, outcome(none, { aisle: 'b' }).id], [3, '', 'b']);
  assert.equal(outcome(V({ shortlist: [], tally: { total: 0, leaders: [] } }), {}).id, 'none');
});

test('closing: the button waits for every tie, and warns about entries left out', () => {
  const s = S({ moments: [V(), V({ id: 'g', title: 'Groufie', phase: 'closed', tally: { total: 4, leaders: ['a', 'c'] } }), V({ id: 'r', title: 'Done', phase: 'revealed', winner: P('w') })] });
  assert.deepEqual(closable(s).map((m) => m.id), ['aisle', 'g']);
  const go = (ui) => /<button[^>]*data-do="cl-go"[^>]*>/.exec(renderClose(s, ui))[0];
  const ui = UI({ part: 'vote', closing: {}, sent: { aisle: { phones: {}, photos: [P('n', { fresh: true, at: 1 })] } } });
  assert.match(go(ui), /disabled/);
  assert.match(renderClose(s, ui), /all 2 votes[\s\S]*Tap the winner in 1 moment first/);
  assert.match(renderClose(s, ui), /1 new entry is not in the vote/);
  assert.doesNotMatch(go({ ...ui, closing: { g: 'c' } }), /disabled/);
  assert.match(renderPhotos(s, ui), /Winners guests can see[\s\S]*G w[\s\S]*data-do="cl-open"/);
  assert.doesNotMatch(renderPhotos(s, { ...ui, edit: { ...edit(), out: ['a'] } }), /cl-open/);
  assert.notDeepEqual(photosState(s, ui), photosState(S({ moments: [V({ tally: { total: 4, leaders: ['c'] } })] }), ui));
});
