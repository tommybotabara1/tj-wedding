/* The row alert and the row check (both on every tab), and the Lanterns tab: who lit a row first (give the prize), the lantern counts,
   closing the game and revealing the winner. Pure: state to HTML. */
import { esc, btn, act, clock, thumb } from './common.js';
import { cardFor, promptOf, lineState } from '../lib/card.js';
import { renderCards } from './cards.js?v=1';

const act1 = (o) => ({ do: 'act', arg: act(o) });
const label = (name, square) => ((promptOf(cardFor(name)[square]) || {}).label || 'Square').replace(/\u00AD/g, '');

/* One card's photos, each beside the square it claims to be. Squares in a row first. */
function photosPanel(ui, c) {
  if (ui.lphotos !== c.card) return '';
  if (!ui.lshots) return '<p class="muted">Loading photos…</p>';
  if (!ui.lshots.length) return '<p class="muted">No photos to show.</p>';
  const inRow = new Set(lineState(ui.lshots.map((p) => p.square)).lines.flat());
  const shots = ui.lshots.slice().sort((a, b) => inRow.has(b.square) - inRow.has(a.square) || a.square - b.square);
  return '<ul class="rows stack">' + shots.map((p) => {
    const asking = ui.confirm === 'lrm:' + p.id;
    return '<li>' + thumb(p) + '<span class="who"><b>' + esc(label(c.name, p.square)) + '</b><small>' + (inRow.has(p.square) ? 'In the row' : 'Not in a row') + '</small></span><span class="btns">' +
      (asking ? '<span class="ask" role="alert">Remove this? It also comes off the screen, and its lantern goes dark.</span>' +
        btn('Remove', { do: 'lantern-remove', arg: p.id, kind: 'danger', k: 'lrmgo:' + p.id }) + btn('Keep', { do: 'confirm', arg: '', k: 'lrmno:' + p.id })
        : btn('Remove', { do: 'confirm', arg: 'lrm:' + p.id, k: 'lrm:' + p.id })) + '</span></li>';
  }).join('') + '</ul>';
}

/* ---------- a row was lit: the alert, then the check ---------- */

// A row that went dark and was lit again is news again.
export const rowKey = (c) => c.card + '@' + c.rowAt;

/* Rows waiting for a check, first lit first. An older server sends no `line`. */
// Once the final winners are saved there is nothing left to check.
export const waitingRows = (s) => ((s.lanterns && !s.lanterns.final && s.lanterns.five) || []).filter((c) => c && !c.given && c.line);

const placeOf = (s, c) => s.lanterns.five.indexOf(c) + 1;
const onScreen = (s, c) => s.screen.mode === 'lanterns-check' && s.screen.card === c.card;

/* The bar at the top of every tab: a row on the big screen, or the next one to check. */
export function rowAlert(s, ui) {
  const rows = waitingRows(s);
  const up = rows.find((c) => onScreen(s, c));
  const next = up || rows.find((c) => !ui.later[rowKey(c)]);
  if (!next || ui.check === next.card) return '';
  const more = up ? 0 : rows.filter((c) => !ui.later[rowKey(c)]).length - 1;
  return '<div class="alert" role="alert"><span class="who"><b>' + esc(next.name) + (up ? ' is on the big screen' : ' lit a row!') + '</b><small>Number ' + placeOf(s, next) + ' of 5' +
    (more > 0 ? ' · ' + more + ' more waiting' : '') + '</small></span>' + btn(up ? 'Finish' : 'Check', { do: 'row-check', arg: next.card, kind: 'dark', k: 'rowbar' }) + '</div>';
}

/* The row's photos beside what each should show, and what to do about them. */
export function rowCheck(s, ui) {
  const c = ui.check && waitingRows(s).find((x) => x.card === ui.check);
  if (!c) return '';
  const up = onScreen(s, c);
  const newest = new Map((ui.cshots || []).map((p) => [p.square, p]));
  const shots = !ui.cshots ? '<p class="muted">Loading photos…</p>' : '<ul class="shots">' + c.line.filter((q) => newest.has(q)).map((q) => {
    const p = newest.get(q);
    const ask = promptOf(cardFor(c.name)[q]);
    return '<li>' + (p.ready === false ? '<span class="noshot">No preview</span>' : thumb(p).replace(' loading="lazy"', '')) + '<small>' + esc(ask ? ask.ask : 'Square') + (p.kind === 'video' ? ' (video)' : '') + '</small>' +
      (!ui.bad ? '' : ui.confirm === 'crm:' + p.id
        ? btn('Yes, remove', { do: 'lantern-remove', arg: p.id, kind: 'danger', k: 'crmgo:' + p.id }) + btn('Keep', { do: 'confirm', arg: '', k: 'crmno:' + p.id })
        : btn('Remove', { do: 'confirm', arg: 'crm:' + p.id, k: 'crm:' + p.id })) + '</li>';
  }).join('') + '</ul>';
  const bad = btn(up ? "Doesn't match" : "Something doesn't match", { do: 'row-bad', arg: '1', k: 'rowbad' });
  const btns = ui.bad ? btn('Back', { do: 'row-bad', arg: '', k: 'rowback' })
    : up ? btn('Confirm and give prize', { do: 'row-give', arg: c.card, kind: 'primary', k: 'rowgive' }) + bad + btn('Take off the screen', { ...act1({ action: 'lantern-check-off' }), k: 'rowoff' })
      : btn('Show on big screen', { do: 'row-show', arg: c.card, kind: 'primary', k: 'rowshow' }) + bad + btn('Later', { do: 'row-later', arg: rowKey(c), k: 'rowlater' });
  const say = ui.bad ? 'Remove the photo that doesn\'t match. It also comes off the big screen, and its lantern goes dark.'
    : up ? 'On the big screen now. Did everyone agree?' : 'Do these match? The LED operator must be on a photo wall slide to show them.';
  return '<section class="card rowcheck"><h2>' + esc(c.name) + ' lit a row</h2><p class="muted">Number ' + placeOf(s, c) + ' of 5 · ' + esc(clock(c.rowAt)) + '</p><p>' + say + '</p>' + shots + '<div class="btns col">' + btns + '</div></section>';
}

const look = (ui, c) => btn(ui.lphotos === c.card ? 'Hide photos' : 'Check photos', { do: 'lantern-photos', arg: ui.lphotos === c.card ? '' : c.card, k: 'lph:' + c.card });

function fiveSection(L, ui) {
  const rows = L.five.map((c, i) => {
    if (!c) return '<li><span class="who"><span class="n">' + (i + 1) + '</span> <span class="muted">Still open</span></span></li>';
    const prize = !c.given ? btn('Give prize', { ...act1({ action: 'lantern-give', card: c.card }), kind: 'primary', k: 'lg:' + c.card })
      : ui.confirm === 'lun:' + c.card ? btn('Yes, take it back', { ...act1({ action: 'lantern-ungive', card: c.card }), k: 'lung:' + c.card }) + btn('Cancel', { do: 'confirm', arg: '', k: 'lunn:' + c.card })
        : btn('Undo', { do: 'confirm', arg: 'lun:' + c.card, k: 'lun:' + c.card });
    return '<li><span class="who"><span class="n">' + (i + 1) + '</span> <b>' + esc(c.name) + '</b><small>Row lit at ' + esc(clock(c.rowAt)) + '</small>' +
      (c.given ? '<small class="ok">Prize given ✓</small>' : '') + '</span><span class="btns">' + (c.line && !c.given ? btn('Check row', { do: 'row-check', arg: c.card, k: 'rowck:' + c.card }) : '') + prize + look(ui, c) + '</span></li>' +
      (ui.lphotos === c.card ? '<li>' + photosPanel(ui, c) + '</li>' : '');
  }).join('');
  return '<section class="card"><h2>First five to light a row</h2><p class="muted">They come to you with their phone. Tap Check row to see the photos and put them on the big screen, or Give prize to skip that.</p><ul class="rows stack">' + rows + '</ul></section>';
}

function mostSection(L, ui) {
  const top = L.most[0];
  const rows = L.most.map((c, i) => '<li><span class="who"><b>' + esc(c.name) + '</b><small>' + c.count + ' of ' + L.total + (i === 0 && L.closedAt && !L.champion ? ' · winner' : '') + '</small></span><span class="btns">' + look(ui, c) + '</span></li>' +
    (ui.lphotos === c.card ? '<li>' + photosPanel(ui, c) + '</li>' : '')).join('');
  let ctl;
  if (L.champion) {
    ctl = '<p class="ok">Winner: ' + esc(L.champion.name) + ', ' + L.champion.count + ' of ' + L.total + '</p>';
  } else if (!L.closedAt) {
    ctl = '<p class="muted">Just before 24A, close the game. The counts come off the big screen until you reveal the winner.</p><div class="btns">' +
      (ui.confirm === 'lclose' ? '<span class="ask" role="alert">Close the game? Photos sent after this won\'t count.</span>' + btn('Close the game', { ...act1({ action: 'lantern-close' }), kind: 'primary', k: 'lclgo' }) + btn('Cancel', { do: 'confirm', arg: '', k: 'lclno' })
        : btn('Close the game', { do: 'confirm', arg: 'lclose', kind: 'primary', k: 'lcl' })) + '</div>';
  } else {
    ctl = '<p>Closed at ' + esc(clock(L.closedAt)) + '. ' + (top ? 'Give the host this name: <b>' + esc(top.name) + '</b>.' : 'Nobody else lit a lantern.') + '</p>' + (top ? '<div class="btns">' +
      (ui.confirm === 'lreveal' ? '<span class="ask" role="alert">Put ' + esc(top.name) + ' on the big screen?</span>' + btn('Reveal', { ...act1({ action: 'lantern-reveal', card: top.card }), kind: 'primary', k: 'lrvgo' }) + btn('Cancel', { do: 'confirm', arg: '', k: 'lrvno' })
        : btn('Reveal the most lanterns', { do: 'confirm', arg: 'lreveal', kind: 'primary', k: 'lrv' })) + '</div>' : '');
  }
  const reopen = !L.closedAt ? '' : '<div class="btns">' + (ui.confirm === 'lopen'
    ? '<span class="ask" role="alert">Reopen the game?' + (L.champion ? ' This takes back the reveal.' : '') + '</span>' + btn('Reopen', { ...act1({ action: 'lantern-reopen' }), k: 'lopgo' }) + btn('Cancel', { do: 'confirm', arg: '', k: 'lopno' })
    : btn('Reopen the game', { do: 'confirm', arg: 'lopen', k: 'lop' })) + '</div>';
  return '<section class="card"><h2>Most lanterns lit</h2><p class="muted">First-five winners are left out, so this prize goes to someone new.</p>' +
    (rows ? '<ul class="rows stack">' + rows + '</ul>' : '<p class="muted">No one yet.</p>') + ctl + reopen + '</section>';
}

export function renderLanterns(s, ui) {
  // Results saved: the cards come first, and the night's own controls are put away.
  const cards = renderCards(ui);
  const over = ui.cards && ui.cards.cards && ui.cards.cards.length;
  if (!over) return cards + game(s, ui);
  return cards + '<div class="btns">' + btn(ui.night ? 'Hide the wedding night controls' : 'Wedding night controls', { do: 'night' }) + '</div>' +
    (ui.night ? '<p class="muted">These count every photo, also the ones marked wrong. They don\'t change what guests see on the photos page.</p>' + game(s, ui) : '');
}

function game(s, ui) {
  const L = s.lanterns;
  if (!L) return '<p class="muted">The leaderboard isn\'t on the server yet.</p>';
  const mode = s.screen.mode;
  const scr = (text, m, off) => btn(text, { ...act1({ action: 'screen', mode: m }), pressed: mode === m, disabled: !!off, k: 'lsc:' + m });
  return '<section class="card"><h2>On the big screen</h2><div class="btns">' + scr('Leaderboard', 'lanterns') + scr('Photo wall', 'wall') +
    (L.champion ? scr('Winner', 'lanterns-winner') : '') + '</div><p class="muted">The LED operator must be on the photo wall slide for these to show.</p></section>' +
    fiveSection(L, ui) + mostSection(L, ui);
}
