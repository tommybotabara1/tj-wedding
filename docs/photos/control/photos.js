/* The Photos tab: every photo guests can't see, with a way to show it, and the
   photos of a vote that is open. Pure functions from state to HTML; the lists
   come from POST /admin/photos, kept in ui by control.js. */
import { mediaUrl, apiBase } from '../lib/api.js';
import { esc, btn, thumb } from './common.js';

const BASE = apiBase(location);
const guest = (p) => p.guest || 'A guest';
// Shown by the operator, but the site has no picture to put in the gallery.
const NOT_YET = "No preview picture yet, so guests can't see it";
const many = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');

/* Why guests can't see it, in a few words. */
export function reason(p) {
  if (p.hidden) return 'Hidden by you';
  if (p.state === 'held') {
    const note = p.note || '';
    return /gesture|finger/i.test(note) ? 'Hand sign looked rude' : /blur/i.test(note) ? 'Too blurry' : 'Held back by the check';
  }
  return p.state === 'error' ? 'The check failed' : 'Not checked yet';
}

const picture = (p, o) => '<button type="button" class="pic" data-do="' + o.do + '" data-arg="' + esc(p.id) + '" data-k="' + esc(o.do + ':' + p.id) + '" aria-label="' + esc(o.label) + '"' +
  (o.pressed != null ? ' aria-pressed="' + o.pressed + '"' : '') + (o.disabled ? ' disabled' : '') + '>' +
  (p.ready ? '<img alt="" loading="lazy" src="' + esc(mediaUrl(BASE, p.copy)) + '">' : 'No preview yet') + (p.kind === 'video' ? '<span class="tag">Video</span>' : '') + '</button>';

/* ---------- hidden photos ---------- */

const listed = (ui) => (Array.isArray(ui.gone) ? ui.gone : []);

function card(p, why, b) {
  return '<li>' + picture(p, { do: 'big', label: 'See it big: ' + guest(p) + ', ' + why }) +
    '<div class="about"><b>' + esc(guest(p)) + '</b><small>' + esc(why) + '</small></div>' + b + '</li>';
}

function hiddenView(ui) {
  if (ui.gone === null) return '<p class="muted">Loading photos…</p>';
  if (ui.gone === 'failed') return '<p class="muted">The photos didn\'t load.</p><div class="btns">' + btn('Try again', { do: 'load-hidden' }) + '</div>';
  const gone = ui.gone.length
    ? '<p class="muted">Guests can\'t see these. Tap a photo to see it big.</p><ul class="grid2">' +
      ui.gone.map((p) => card(p, reason(p), btn('Show to guests', { do: 'ph-show', arg: p.id, kind: 'primary' }))).join('') + '</ul>'
    : '<p class="muted">Nothing is hidden. Guests can see every photo.</p>';
  return gone + (ui.shown.length ? '<h2>Shown by you</h2><p class="muted">You put these in the gallery yourself.</p><ul class="grid2">' +
    ui.shown.map((p) => card(p, p.ready ? (p.square ? p.square.label : p.moment || 'Plain share') : NOT_YET, btn('Hide again', { do: 'ph-hide', arg: p.id }))).join('') + '</ul>' : '');
}

/* One photo or video filling the screen, with what showing it would do. */
export function renderBig(ui) {
  const all = [...listed(ui), ...ui.shown];
  const i = all.findIndex((p) => p.id === ui.big);
  const top = (t) => '<div class="bigtop"><span class="muted">' + t + '</span><button type="button" class="link" data-do="big-close" data-k="big-close">Close</button></div>';
  if (i < 0) return top('') + '<p class="loading">This photo is not in the list any more.</p>';
  const p = all[i];
  const up = i >= listed(ui).length;
  const src = (u) => esc(mediaUrl(BASE, u));
  const media = p.kind === 'video' && p.orig ? '<video controls playsinline preload="metadata"' + (p.ready ? ' poster="' + src(p.copy) + '"' : '') + ' src="' + src(p.orig) + '"></video>'
    : p.ready ? '<img alt="" src="' + src(p.copy) + '">' : '<p class="muted">No preview yet</p>';
  const from = p.square ? 'Light the Lanterns: “' + p.square.label + '”' : p.moment || 'Plain share';
  const where = 'the gallery' + (p.square ? ' and on the lantern card' : '');
  return top((i + 1) + ' of ' + all.length) + '<div class="bigpic">' + media + '</div><div class="bigsay"><h2>' + esc(guest(p)) + '</h2><p>' + esc(from) + '</p>' +
    (up ? (p.ready ? '<p class="ok">Guests can see this one.</p>' : '<p class="flag">' + NOT_YET + '.</p>')
      : '<p class="muted">' + esc(reason(p)) + (p.note && p.state === 'held' ? '. The check said: “' + esc(p.note) + '”' : '.') + '</p>' +
        '<p class="muted">If you show it, every guest can see it in ' + where + (p.ready ? '' : ' once its preview picture is ready') + '. You can hide it again anytime.</p>') +
    '<div class="btns">' + (up ? btn('Hide again', { do: 'ph-hide', arg: p.id }) : btn('Show to guests', { do: 'ph-show', arg: p.id, kind: 'primary' })) + '</div>' +
    '<div class="btns">' + btn('‹ Back', { do: 'big', arg: i ? all[i - 1].id : '', disabled: !i, k: 'big-prev' }) +
    btn('Next ›', { do: 'big', arg: i < all.length - 1 ? all[i + 1].id : '', disabled: i === all.length - 1, k: 'big-next' }) + '</div></div>';
}

/* ---------- the photos of an open vote ---------- */

// The list as it will be after Save: the ones that stay, in order, then the new ones.
export const nextIds = (e) => [...e.items.filter((x) => !e.out.includes(x.id)).map((x) => x.id), ...e.add.map((x) => x.id)];

const editOf = (m, ui) => (ui.edit && ui.edit.moment === m.id ? ui.edit : { items: m.shortlist, out: [], add: [] });

// "Today, 11:08 AM", or "Dec 27, 6:15 PM".
export function sentAt(ms, now = Date.now()) {
  const d = new Date(ms);
  const day = d.toDateString() === new Date(now).toDateString() ? 'Today' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return day + ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

// What was sent for this moment and is not in its vote, nor about to be.
function outside(m, ui) {
  const s = ui.sent && ui.sent[m.id];
  const e = editOf(m, ui);
  const have = new Set([...m.shortlist, ...e.items, ...e.add].map((x) => x.id));
  return s ? s.photos.filter((p) => !have.has(p.id)) : [];
}

/* The place in the vote of the photo that came from the same phone, or 0. */
export function twinOf(m, ui, p) {
  const e = editOf(m, ui);
  const phones = ((ui.sent && ui.sent[m.id]) || {}).phones || {};
  return nextIds(e).findIndex((id) => (phones[id] || (e.add.find((x) => x.id === id) || {}).phone) === p.phone) + 1;
}

function sentRows(m, ui) {
  if (ui.sent === null) return '<p class="muted">Loading what else was sent…</p>';
  if (ui.sent === 'failed') return '<p class="muted">The other entries didn\'t load.</p><div class="btns">' + btn('Try again', { do: 'load-sent', k: 'load-sent:' + m.id }) + '</div>';
  const rest = outside(m, ui);
  if (!rest.length) return '<p class="muted">Every entry sent for this moment is in the vote.</p>';
  return '<h3 class="part">Sent, not in the vote (' + rest.length + ')</h3><ul class="vrows">' + rest.map((p) => {
    const twin = twinOf(m, ui, p);
    return '<li' + (p.fresh ? ' class="fresh"' : '') + '>' + thumb(p) + '<div><b>' + esc(guest(p)) + '</b>' + (p.kind === 'video' ? ' <span class="tag">video</span>' : '') +
      (p.fresh ? ' <span class="pill">New</span>' : '') + (twin ? '<small class="flag">Same phone as photo ' + twin + '</small>' : '<small>' + esc(sentAt(p.at)) + '</small>') + '</div>' +
      btn('Add', { do: 'vt-add', arg: m.id + '|' + p.id, kind: twin ? 'quiet' : 'primary', disabled: !!twin }) + '</li>';
  }).join('') + '</ul>';
}

// New entries still outside their vote, one list per moment that has any.
const newOnes = (s, ui) => s.moments.filter((m) => m.phase === 'voting').map((m) => ({ title: m.title, n: outside(m, ui).filter((p) => p.fresh).length })).filter((x) => x.n);
const newCount = (s, ui) => newOnes(s, ui).reduce((n, x) => n + x.n, 0);

function newBar(s, ui) {
  const n = newCount(s, ui);
  return n ? '<div class="newbar"><b>' + (n === 1 ? '1 new entry is' : n + ' new entries are') + ' not in the vote yet</b><p class="muted">' + esc(newOnes(s, ui).map((x) => x.title).join(', ')) + '</p></div>' : '';
}

function votePhotos(m, ui) {
  const e = editOf(m, ui);
  const ids = nextIds(e);
  const row = (p, cls, line, b) => '<li' + (cls ? ' class="' + cls + '"' : '') + '>' + thumb(p) + '<div>' +
    (ids.includes(p.id) ? '<span class="n">' + (ids.indexOf(p.id) + 1) + '</span> ' : '') + '<b>' + esc(guest(p)) + '</b>' +
    (p.kind === 'video' ? ' <span class="tag">video</span>' : '') + '<small>' + line + '</small></div>' + b + '</li>';
  // Votes come from the newest state, not from when the change was started.
  const votes = new Map(m.shortlist.map((x) => [x.id, x.votes]));
  return '<h3 class="part">In the vote (' + ids.length + ')</h3><ul class="vrows">' + e.items.map((p) => (e.out.includes(p.id)
    ? row(p, 'out', 'Will be removed', btn('Undo', { do: 'ed-back', arg: p.id }))
    : row(p, '', many(votes.get(p.id) || 0, 'vote'), btn('Remove', { do: 'ed-out', arg: m.id + '|' + p.id, disabled: ids.length <= 1 })))).join('') +
    e.add.map((p) => row(p, 'new', p.off ? 'New, and will show in the gallery' : 'New', btn('Undo', { do: 'ed-back', arg: p.id }))).join('') + '</ul>' +
    sentRows(m, ui) + '<div class="btns">' + btn('Add from all photos', { do: 'pk-open', arg: m.id }) + '</div>';
}

/* ---------- closing the votes ---------- */

export const closable = (s) => s.moments.filter((m) => m.phase === 'voting' || m.phase === 'closed');

/* Who wins a moment as the votes stand. pool: the photos in the lead, or every one if
   nobody voted. id: the winner, '' while a tie waits for a tap, 'none' with no photos left. */
export function outcome(m, picks) {
  const lead = m.tally ? m.tally.leaders : [];
  const pool = m.shortlist.filter((x) => !lead.length || lead.includes(x.id));
  const id = !pool.length ? 'none' : pool.length === 1 && lead.length ? pool[0].id : pool.some((x) => x.id === picks[m.id]) ? picks[m.id] : '';
  return { pool, id, tie: pool.length > 1 || (pool.length === 1 && !lead.length), votes: lead.length > 0 };
}

export function renderClose(s, ui) {
  const list = closable(s);
  const left = list.filter((m) => !outcome(m, ui.closing).id).length;
  const fresh = newCount(s, ui);
  const cards = list.map((m) => {
    const o = outcome(m, ui.closing);
    const votes = new Map(m.shortlist.map((x) => [x.id, x.votes]));
    const rows = o.pool.map((x) => '<li>' + thumb(x) + '<div><b>' + esc(guest(x)) + '</b>' + (x.kind === 'video' ? ' <span class="tag">video</span>' : '') +
      '<small>' + many(votes.get(x.id) || 0, 'vote') + '</small></div>' +
      (o.tie ? btn(o.id === x.id ? '✓ Winner' : 'Pick', { do: 'cl-pick', arg: m.id + '|' + x.id, kind: o.id === x.id ? 'primary' : 'quiet', pressed: o.id === x.id })
        : '<span class="pill">Winner</span>') + '</li>').join('');
    return '<section class="card"><h2>' + esc(m.title) + '</h2>' + (o.tie ? '<p class="flag">' + (o.votes ? "It's a tie. Tap the winner." : 'Nobody has voted. Tap the winner.') + '</p>' : '') +
      (rows ? '<ul class="vrows">' + rows + '</ul>' : '<p class="muted">No photos left, so no winner.</p>') + '</section>';
  }).join('');
  return '<div class="bigtop"><h2>Close voting</h2><button type="button" class="link" data-do="cl-close" data-k="cl-close">Cancel</button></div><main>' +
    '<p class="muted">These are the winners if you close voting now. Guests see nothing until you tap the button below.</p>' +
    (fresh ? '<div class="newbar"><b>' + (fresh === 1 ? '1 new entry is' : fresh + ' new entries are') + ' not in the vote</b><p class="muted">To add ' + (fresh === 1 ? 'it' : 'them') + ', tap Cancel first.</p></div>' : '') +
    cards + '</main><div class="foot"><div><b>' + (list.length === 1 ? 'This closes the vote for good' : 'This closes all ' + list.length + ' votes for good') + '</b><p class="muted">' +
    (left ? 'Tap the winner in ' + many(left, 'moment') + ' first.' : 'Guests will see the winners within a minute.') + '</p><div class="btns">' +
    btn('Close voting and show the winners', { do: 'cl-go', kind: 'primary', disabled: !!left }) + '</div></div></div>';
}

// The winners guests see, once there are any.
function winnersView(s) {
  const done = s.moments.filter((m) => m.phase === 'revealed');
  return done.length ? '<section class="card"><h2>Winners guests can see</h2><ul class="vrows">' + done.map((m) => '<li>' + (m.winner ? thumb(m.winner) : '<span></span>') +
    '<div><b>' + (m.winner ? esc(guest(m.winner)) : 'No winner') + '</b><small>' + esc(m.title) + '</small></div></li>').join('') + '</ul></section>' : '';
}

function voteView(s, ui) {
  const open = s.moments.filter((m) => m.phase === 'voting');
  const shut = s.moments.filter((m) => m.phase !== 'voting' && m.phase !== 'revealed');
  const n = closable(s).length;
  const changing = ui.edit && (ui.edit.out.length || ui.edit.add.length);
  const cards = open.map((m) => '<section class="card"><h2>' + esc(m.title) + '</h2><p class="ok">Voting is open</p>' + votePhotos(m, ui) + '</section>').join('');
  return newBar(s, ui) + winnersView(s) + (cards || '<p class="muted">No voting is open right now.</p>') +
    (shut.length ? '<p class="muted">Not open for voting: ' + esc(shut.map((m) => m.title).join(', ')) + '.</p>' : '') +
    (n && !changing ? '<section class="card"><h2>Close voting</h2><p class="muted">Voting stays open until you close it. You will see the winners first.</p><div class="btns">' + btn('See the winners and close', { do: 'cl-open' }) + '</div></section>' : '') + saveBar(s, ui);
}

function saveBar(s, ui) {
  const e = ui.edit;
  const m = e && s.moments.find((x) => x.id === e.moment);
  if (!m || (!e.out.length && !e.add.length)) return '';
  const lost = m.shortlist.filter((x) => e.out.includes(x.id)).reduce((n, x) => n + x.votes, 0);
  const said = [e.add.length && e.add.length + ' added', e.out.length && e.out.length + ' removed'].filter(Boolean).join(', ');
  return '<div class="foot"><div><b>' + esc(m.title) + ': ' + said + '</b><p class="muted">' +
    (lost ? many(lost, 'vote') + ' on what you removed will stop counting. Those guests can vote again.' : 'Votes on the photos that stay are kept.') + '</p>' +
    '<div class="btns">' + btn('Save changes', { do: 'ed-save', kind: 'primary' }) + btn('Cancel', { do: 'ed-cancel' }) + '</div></div></div>';
}

/* Why a photo can't be picked, or '' when it can. */
export function blockOf(ui, p) {
  const { edit: e, pick } = ui;
  if (e.items.some((x) => x.id === p.id)) return e.out.includes(p.id) ? 'Tap Undo to put it back' : 'Already in';
  if (e.add.some((x) => x.id === p.id)) return 'Already added';
  if (!p.ready) return 'No preview yet';
  const ids = nextIds(e);
  const stay = ids.findIndex((id) => (pick.phones[id] || (e.add.find((x) => x.id === id) || {}).phone) === p.phone);
  if (stay >= 0) return 'Same phone as photo ' + (stay + 1);
  return pick.sel.some((x) => x.phone === p.phone) ? 'Same phone as one you picked' : '';
}

/* Why a removed photo can't go back in, or '' when it can: its
   phone may have been taken by one added since. */
export function undoBlock(e, id) {
  if (!e.out.includes(id)) return '';
  const phone = (e.phones || {})[id];
  const twin = phone && e.add.find((x) => x.phone === phone);
  return twin ? 'You added another photo from the same phone (' + guest(twin) + '). Undo that one first.' : '';
}

export function renderPicker(s, ui) {
  const p = ui.pick;
  const m = s.moments.find((x) => x.id === p.moment);
  const list = p.lists[p.tab];
  // Until the moment's own list is in, we can't tell which photos share a phone.
  const wait = !p.lists.moment;
  const rows = (list || []).map((x) => {
    const on = p.sel.some((y) => y.id === x.id);
    const no = on ? '' : blockOf(ui, x);
    return '<li>' + picture(x, { do: 'pk-tap', label: guest(x) + (no ? ', ' + no : ''), pressed: on, disabled: !!no || wait }) +
      '<small' + (on ? ' class="yes">✓ ' + esc(guest(x)) : no ? ' class="no">' + esc(no) : '>' + esc(guest(x))) + '</small></li>';
  }).join('');
  const tabs = [['moment', 'Sent for this'], ['all', 'All photos'], ['hidden', 'Hidden']].map(([id, l]) => btn(l, { do: 'pk-tab', arg: id, pressed: p.tab === id })).join('');
  const off = p.sel.filter((x) => x.off).length;
  const n = p.sel.length;
  return '<div class="bigtop"><h2>Add to ' + esc(m.title) + '</h2><button type="button" class="link" data-do="pk-close" data-k="pk-close">Close</button></div><main>' +
    '<div class="pick2 small">' + tabs + '</div><p class="muted">Tap to pick. One photo per phone.</p>' +
    (rows ? '<ul class="grid3">' + rows + '</ul>' : p.loading[p.tab] ? '' : list ? '<p class="muted">Nothing here.</p>' : '<div class="btns">' + btn('Try again', { do: 'pk-tab', arg: p.tab, k: 'pk-again' }) + '</div>') +
    (p.loading[p.tab] ? '<p class="muted">Loading photos…</p>' : p.tab === 'all' && p.next ? '<div class="btns">' + btn('Show more', { do: 'pk-more' }) + '</div>' : '') + '</main>' +
    '<div class="foot"><div>' + (off ? '<p class="flag">' + (off === 1 ? 'The hidden photo' : 'The ' + off + ' hidden photos') + ' will also show in the gallery.</p>' : '') +
    '<div class="btns">' + btn(n ? 'Add ' + many(n, 'photo') : 'Add', { do: 'pk-add', kind: 'primary', disabled: !n, k: 'pk-add' }) + btn('Cancel', { do: 'pk-close', k: 'pk-no' }) + '</div></div></div>';
}

/* ---------- the tab ---------- */

// Just what this tab shows of the polled state, so a poll that changes nothing here redraws nothing.
export function photosState(s, ui) {
  if (ui.big || ui.pick) return null;
  return [s.settings, s.log[0], s.counts, s.lanterns, s.screen, s.moments.map((m) => [m.id, m.phase, m.shortlist, m.winner, m.tally && m.tally.leaders])];
}

export function renderPhotos(s, ui) {
  const n = Array.isArray(ui.gone) ? ui.gone.length : (s.counts.waiting || 0) + (s.counts.hidden || 0);
  return '<div class="pick2">' + btn('Hidden (' + n + ')', { do: 'part', arg: 'hidden', pressed: ui.part === 'hidden' }) +
    btn('Voting' + (newCount(s, ui) ? ' (' + newCount(s, ui) + ' new)' : ''), { do: 'part', arg: 'vote', pressed: ui.part === 'vote' }) + '</div>' + (ui.part === 'vote' ? voteView(s, ui) : hiddenView(ui));
}
