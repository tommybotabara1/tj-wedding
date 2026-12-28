/* The Photos tab: every photo guests can't see, with a way to show it, and the
   photos of a vote that is open. Pure functions from state to HTML; the lists
   come from POST /admin/photos, kept in ui by control.js. */
import { mediaUrl, apiBase } from '../lib/api.js';
import { esc, btn, thumb } from './common.js';

const BASE = apiBase(location);
const MAX = 5;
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

function votePhotos(m, ui) {
  const e = ui.edit && ui.edit.moment === m.id ? ui.edit : { items: m.shortlist, out: [], add: [] };
  const ids = nextIds(e);
  const row = (p, cls, line, b) => '<li' + (cls ? ' class="' + cls + '"' : '') + '>' + thumb(p) + '<div>' +
    (ids.includes(p.id) ? '<span class="n">' + (ids.indexOf(p.id) + 1) + '</span> ' : '') + '<b>' + esc(guest(p)) + '</b>' +
    (p.kind === 'video' ? ' <span class="tag">video</span>' : '') + '<small>' + line + '</small></div>' + b + '</li>';
  // Votes come from the newest state, not from when the change was started.
  const votes = new Map(m.shortlist.map((x) => [x.id, x.votes]));
  return '<ul class="vrows">' + e.items.map((p) => (e.out.includes(p.id)
    ? row(p, 'out', 'Will be removed', btn('Undo', { do: 'ed-back', arg: p.id }))
    : row(p, '', many(votes.get(p.id) || 0, 'vote'), btn('Remove', { do: 'ed-out', arg: m.id + '|' + p.id, disabled: ids.length <= 1 })))).join('') +
    e.add.map((p) => row(p, 'new', p.off ? 'New, and will show in the gallery' : 'New', btn('Undo', { do: 'ed-back', arg: p.id }))).join('') + '</ul>' +
    '<div class="btns">' + btn('Add a photo', { do: 'pk-open', arg: m.id, disabled: ids.length >= MAX }) + '</div><p class="muted">' + ids.length + ' of ' + MAX + ' photos</p>';
}

function voteView(s, ui) {
  const open = s.moments.filter((m) => m.phase === 'voting');
  const shut = s.moments.filter((m) => m.phase !== 'voting');
  const cards = open.map((m) => '<section class="card"><h2>' + esc(m.title) + '</h2><p class="ok">Voting is open and stays open</p>' + votePhotos(m, ui) + '</section>').join('');
  return (cards || '<p class="muted">No voting is open right now.</p>') +
    (shut.length ? '<p class="muted">Not open for voting: ' + esc(shut.map((m) => m.title).join(', ')) + '.</p>' : '') + saveBar(s, ui);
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
  if (pick.sel.some((x) => x.phone === p.phone)) return 'Same phone as one you picked';
  return ids.length + pick.sel.length >= MAX ? 'That makes 5 already' : '';
}

/* Why a removed photo can't go back in, or '' when it can: its place or its
   phone may have been taken by one added since. */
export function undoBlock(e, id) {
  if (!e.out.includes(id)) return '';
  if (nextIds(e).length >= MAX) return 'There are 5 photos already. Undo one of the new ones first.';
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
    '<div class="pick2 small">' + tabs + '</div><p class="muted">Tap to pick. One photo per phone, up to ' + MAX + ' in all.</p>' +
    (rows ? '<ul class="grid3">' + rows + '</ul>' : p.loading[p.tab] ? '' : list ? '<p class="muted">Nothing here.</p>' : '<div class="btns">' + btn('Try again', { do: 'pk-tab', arg: p.tab, k: 'pk-again' }) + '</div>') +
    (p.loading[p.tab] ? '<p class="muted">Loading photos…</p>' : p.tab === 'all' && p.next ? '<div class="btns">' + btn('Show more', { do: 'pk-more' }) + '</div>' : '') + '</main>' +
    '<div class="foot"><div>' + (off ? '<p class="flag">' + (off === 1 ? 'The hidden photo' : 'The ' + off + ' hidden photos') + ' will also show in the gallery.</p>' : '') +
    '<div class="btns">' + btn(n ? 'Add ' + many(n, 'photo') : 'Add', { do: 'pk-add', kind: 'primary', disabled: !n, k: 'pk-add' }) + btn('Cancel', { do: 'pk-close', k: 'pk-no' }) + '</div></div></div>';
}

/* ---------- the tab ---------- */

// Just what this tab shows of the polled state, so a poll that changes nothing here redraws nothing.
export function photosState(s, ui) {
  if (ui.big || ui.pick) return null;
  return [s.settings, s.log[0], s.counts, s.lanterns, s.screen, s.moments.map((m) => [m.id, m.phase, m.shortlist])];
}

export function renderPhotos(s, ui) {
  const n = Array.isArray(ui.gone) ? ui.gone.length : (s.counts.waiting || 0) + (s.counts.hidden || 0);
  return '<div class="pick2">' + btn('Hidden (' + n + ')', { do: 'part', arg: 'hidden', pressed: ui.part === 'hidden' }) +
    btn('Voting', { do: 'part', arg: 'vote', pressed: ui.part === 'vote' }) + '</div>' + (ui.part === 'vote' ? voteView(s, ui) : hiddenView(ui));
}
