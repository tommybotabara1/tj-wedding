/* The Lanterns tab after the wedding: every card, its photos marked correct or
   wrong, and the question when that would change the winners. Pure functions
   from state to HTML; the data comes from POST /admin/cards, kept in ui by
   control.js: ui.cards (null loading, 'failed', or {cards, winners}),
   ui.ck (null, or {id, name, card, squares, at: the square shown big or null}). */
import { mediaUrl, apiBase } from '../lib/api.js';
import { esc, btn } from './common.js';

const BASE = apiBase(location);
const src = (u) => esc(mediaUrl(BASE, u));
const top = (left) => '<div class="bigtop"><span class="muted">' + esc(left) + '</span><button type="button" class="link" data-do="ck-close" data-k="ck-close">Close</button></div>';

// The squares with a photo, as places on the card.
export const sentAt = (ck) => ck.squares.map((s, i) => (s.sent && s.photo ? i : -1)).filter((i) => i >= 0);

/* ---------- the winners would change ---------- */

function winnersCard(w) {
  const row = (place, a, b) => '<tr><th scope="row">' + place + '</th><td>' + esc(a || 'No one') + '</td><td' + (a !== b ? ' class="new"' : '') + '>' + esc(b || 'No one') + '</td></tr>';
  const most = (x) => x.most.name + ', ' + x.most.count;
  const n = Math.max(w.now.five.length, w.next.five.length);
  const name = (x, i) => (x.five[i] || {}).name;
  return '<section class="card winq"><h2>Your changes affect the winners</h2><table><thead><tr><td></td><th scope="col">Winners now</th><th scope="col">With your changes</th></tr></thead><tbody>' +
    Array.from({ length: n }, (_, i) => row(i + 1, name(w.now, i), name(w.next, i))).join('') + row('Most', most(w.now), most(w.next)) + '</tbody></table>' +
    '<p class="muted">Guests still see the winners now until you choose.</p><div class="btns col">' +
    btn('Use the new winners', { do: 'ck-win', arg: 'use', kind: 'primary' }) + btn('Keep the winners now', { do: 'ck-win', arg: 'keep' }) + '</div></section>';
}

/* ---------- the list ---------- */

export function renderCards(ui) {
  if (ui.cards == null) return '<p class="muted">Loading the cards…</p>';
  if (ui.cards === 'failed') return '<section class="card"><h2>Check the cards</h2><p class="muted">The cards didn\'t load.</p><div class="btns">' + btn('Try again', { do: 'ck-load' }) + '</div></section>';
  const { cards, winners } = ui.cards;
  if (!cards.length) return ''; // the game isn't over: only its own controls
  const kept = winners && winners.kept && !ui.ask;
  return (kept ? '<section class="card"><p>You kept the winners, but the cards point to different ones.</p><div class="btns">' + btn('See the difference', { do: 'ck-ask' }) + '</div></section>'
    : winners ? winnersCard(winners) : '') + '<h2>Check the cards</h2><p class="muted">Tap a guest to check each photo on their card.</p><ul class="cards">' +
    cards.map((c) => '<li><button type="button" data-do="ck-open" data-arg="' + esc(c.id) + '" data-k="ck:' + esc(c.id) + '"><b>' + esc(c.name || 'A guest') + '</b><span>' + c.count + ' correct' +
      (c.wrong ? '<em>' + c.wrong + ' wrong</em>' : '') + '</span><i aria-hidden="true">›</i></button></li>').join('') + '</ul>';
}

/* ---------- one card, and one of its photos ---------- */

function grid(ck) {
  return '<div class="sqs">' + ck.squares.map((s, i) => {
    if (s.free) return '<div class="sq free">Free</div>';
    if (!s.sent || !s.photo) return '<div class="sq">' + esc(s.label) + '</div>';
    return '<button type="button" class="sq ' + (s.ok ? 'good' : 'bad') + '" data-do="ck-sq" data-arg="' + i + '" data-k="sq:' + i + '" aria-label="' + esc(s.label) + ', ' + (s.ok ? 'correct' : 'wrong') + '">' +
      (s.ready ? '<img alt="" src="' + src(s.photo.copy) + '">' : '<span>' + esc(s.label) + '</span>') + '<u aria-hidden="true">' + (s.ok ? '✓' : '✕') + '</u></button>';
  }).join('') + '</div>';
}

export function renderCard(ui) {
  const ck = ui.ck;
  if (!ck.squares) return top('Light the Lanterns') + '<div class="bigsay"><h2>' + esc(ck.name) + '</h2><p class="muted">Loading photos…</p></div>';
  if (ck.at != null) return onePhoto(ck);
  const at = sentAt(ck);
  const good = at.filter((i) => ck.squares[i].ok).length;
  return top('Light the Lanterns') + '<div class="bigsay"><h2>' + esc(ck.name) + '</h2><p><b>' + good + ' correct, ' + (at.length - good) + ' wrong</b></p><p class="muted">Tap a photo to check it.</p>' + grid(ck) +
    '<p class="muted"><b class="lit">✓ Correct</b>: the lantern is lit and counts.</p><p class="muted"><b class="miss">✕ Wrong</b>: guests see it in gray and it doesn\'t count.</p><p class="muted">No photo: nothing was sent for that square.</p></div>';
}

function onePhoto(ck) {
  const at = sentAt(ck);
  const n = at.indexOf(ck.at);
  const s = ck.squares[ck.at];
  const p = s.photo;
  const media = p.kind === 'video' && p.orig ? '<video controls playsinline preload="metadata"' + (s.ready ? ' poster="' + src(p.copy) + '"' : '') + ' src="' + src(p.orig) + '"></video>'
    : s.ready ? '<img alt="" src="' + src(p.copy) + '">' : '<p class="muted">No preview yet</p>';
  const mark = (text, ok) => btn(text, { do: 'ck-mark', arg: ck.at + '|' + (ok ? 1 : 0), pressed: s.ok === ok, k: 'mark:' + (ok ? 1 : 0) });
  return top((n + 1) + ' of ' + at.length + ' photos') + '<p class="asked"><i>This square asked for</i>' + esc(s.ask) + '</p><div class="bigpic short">' + media + '</div><div class="bigsay"><h2>' + esc(ck.name) + '</h2>' +
    '<p class="' + (s.ok ? 'lit' : 'miss') + '" role="status"><b>' + (s.ok ? 'Marked correct now' : 'Marked wrong now') + '</b></p>' +
    (s.shown ? '' : '<p class="muted">Guests can\'t see this photo, but its lantern still counts when it is correct.</p>') +
    '<div class="btns two">' + mark('✓ Correct', true) + mark('✕ Wrong', false) + '</div><div class="btns two">' +
    btn('‹ Back', { do: 'ck-sq', arg: n > 0 ? at[n - 1] : '', disabled: n <= 0, k: 'sq-prev' }) + btn('Next ›', { do: 'ck-sq', arg: n < at.length - 1 ? at[n + 1] : '', disabled: n >= at.length - 1, k: 'sq-next' }) + '</div>' +
    '<div class="btns">' + btn('See the whole card', { do: 'ck-sq', arg: '', k: 'sq-all' }) + '</div><p class="muted">Saves right away. You can change it back anytime.</p></div>';
}
