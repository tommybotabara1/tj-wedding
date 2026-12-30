/* The control page. One phone, big buttons. It keeps the last state from
   GET /admin/state, polls it every 5 s while visible, and sends every tap to
   POST /admin/act, which answers with the new state. Views live in runsheet.js
   and everything.js; this file is the password and name gate, polling, taps,
   practice clearing, the reset and the frame around the views. */
import { apiBase, call } from '../lib/api.js';
import { esc, btn, clock } from './common.js';
import { renderRunSheet, renderShowPanel, picksFor } from './runsheet.js';
import { renderEverything, resetReady } from './everything.js';
import { renderPhotos, renderBig, renderPicker, nextIds, blockOf, undoBlock, photosState, twinOf, renderClose, closable, outcome } from './photos.js?v=4';
import { renderLanterns, rowAlert, rowCheck, rowKey, waitingRows } from './lanterns.js?v=2';
import { renderCard } from './cards.js?v=1';

const PW_KEY = 'tj-photos-admin';
const OP_KEY = 'tj-photos-operator';
const POLL_MS = 5000;
const BASE = apiBase(location);

/* Inside the LED show's control page and phone remote (docs/show-r8m3) this page runs in a frame, with only
   the voting steps of one slide: ?show=1-3, 4-6 or awards. The show hands over the control
   password, and is told how things stand, how tall to make the frame, and which keys were
   pressed here (so a clicker still moves the slides). */
const PART = window.parent !== window ? (/^(1-3|4-6|awards)$/.exec(new URLSearchParams(location.search).get('show') || '') || [''])[0] : '';
const tell = (m) => { if (PART) window.parent.postMessage({ tjVoting: m }, '*'); };
let told = '';
const tellStatus = (status) => { if (status !== told) { told = status; tell({ status }); } };

const store = {
  get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
};
const $ = (id) => document.getElementById(id);

let admin = store.get(PW_KEY);
let operator = PART ? 'Booth laptop' : store.get(OP_KEY);
let S = null;          // last good /admin/state
let offline = false;
let busy = false;      // one action at a time, so a double tap can't double up
let seq = 0;           // a poll that started before an action must not overwrite its answer
let gateMsg = '';
let drawn = '';        // signature of what is on screen, to skip identical redraws
let timer = 0;
let noteTimer = 0;
let shownAt = 0;       // when this phone put a row on the big screen

// View state. Everything the screen shows is state + ui, so a redraw loses nothing.
const ui = { tab: 'run', confirm: null, review: null, addFor: null, picks: {}, open: {}, tie: {}, clearing: null, clearFail: false, resetText: '', resetting: null, resetFail: false, lphotos: '', lshots: null, check: '', cshots: null, bad: false, later: {},
  part: 'hidden', gone: null, shown: [], sent: null, big: '', edit: null, pick: null, closing: null, cards: null, ck: null, ask: false, night: false };

const api = (method, path, json) => call(BASE, method, path, { admin, json, timeout: method === 'GET' ? 8000 : 0 });

function note(msg) {
  const n = $('note');
  clearTimeout(noteTimer);
  n.textContent = msg;
  n.hidden = !msg;
  if (msg) noteTimer = setTimeout(() => note(''), 7000);
}

/* ---------- talking to the Worker ---------- */

async function refresh() {
  const my = ++seq;
  const r = await api('GET', '/admin/state');
  if (my !== seq) return;
  if (r.status === 403) return lock("That password didn't work.");
  if (r.ok) { S = r.body; offline = false; } else offline = true;
  draw();
  if (r.ok && ui.tab === 'pho' && !ui.big && !ui.pick && Date.now() - sentTime > SENT_MS) loadSent();
}

function lock(msg) {
  admin = '';
  store.del(PW_KEY);
  gateMsg = msg || '';
  S = null;
  draw();
}

async function post(payload) {
  seq++;
  const r = await api('POST', '/admin/act', { ...payload, by: operator });
  if (r.ok) { S = r.body; offline = false; }
  return r;
}

async function exclusive(fn) {
  if (busy) return;
  busy = true;
  document.body.classList.add('busy');
  try { await fn(); } finally { busy = false; document.body.classList.remove('busy'); draw(); }
}

// Says what went wrong in plain words and refreshes, so the phone is never left stale.
async function failed(r) {
  if (r.status === 403) return lock("That password didn't work.");
  if (r.status === 409 && r.body && r.body.error === 'wedding-day') { ui.confirm = null; note('That\'s off-limits on the wedding day.'); await refresh(); return; }
  if (r.status === 409) note('Someone already did that. Updated.');
  else if (r.status === 0) { note("Couldn't reach the server. Try again."); return; }
  else note("That didn't work. Updated.");
  await refresh();
}

const act = (payload) => exclusive(async () => {
  const r = await post(payload);
  if (r.ok) { ui.confirm = null; note(''); } else await failed(r);
});

// Reveal from closed. A tie, or nobody voting, answers 400 pick-a-winner with the entries to choose from.
const reveal = (moment, winner) => exclusive(async () => {
  const r = await post({ action: 'reveal', moment, ...(winner ? { winner } : {}) });
  if (r.ok) { delete ui.tie[moment]; note(''); return; }
  if (r.status === 400 && r.body && r.body.error === 'pick-a-winner') { ui.tie[moment] = r.body.leaders || []; return; }
  delete ui.tie[moment];
  await failed(r);
});

// Opens each moment that has picks and carries on past the ones that can't open.
// A moment with one entry is awarded directly; one with none gets "No winner".
const openVoting = (ids) => exclusive(async () => {
  const opened = [], direct = [], none = [], unready = [], refused = [], blocked = [];
  for (const id of ids) {
    const m = S.moments.find((x) => x.id === id);
    if (!m || m.phase !== 'entries') continue;
    const picks = picksFor(ui, m);
    if (!picks.length) { (m.entryCount === 0 ? none : m.entryCount === 1 ? direct : unready).push(m.title); continue; }
    const r = await post({ action: 'open-voting', moment: id, shortlist: picks });
    if (r.ok) { opened.push(m.title); delete ui.picks[id]; continue; }
    if (r.status === 0 || r.status === 403) { await failed(r); return; }
    const why = r.body && r.body.error;
    if (r.status === 400 && (why === 'not-eligible' || why === 'one-per-phone')) {
      blocked.push(m.title + (why === 'one-per-phone' ? ' (two photos from one phone)' : ' (a held, unchecked or hidden photo)'));
      continue;
    }
    refused.push(m.title);
  }
  if (!blocked.length && (ids.length > 1 || ui.review !== 'all')) ui.review = null; // stay in the review to fix a refused pick
  ui.addFor = null;
  const bits = [];
  if (opened.length) bits.push('Voting open for ' + opened.length + (opened.length === 1 ? ' moment.' : ' moments.'));
  if (direct.length) bits.push('Award directly: ' + direct.join(', ') + '.');
  if (none.length) bits.push('No entries: ' + none.join(', ') + '.');
  if (unready.length) bits.push('Needs picks: ' + unready.join(', ') + '.');
  if (blocked.length) bits.push("Can't open yet: " + blocked.join(', ') + '. Take the photo out, or Show it first.');
  if (refused.length) { bits.push('Someone already changed: ' + refused.join(', ') + '.'); await refresh(); }
  note(bits.join(' '));
});

// Clearing runs in passes. Keep going while the count drops; stop if it stalls.
const clearPractice = () => exclusive(async () => {
  ui.confirm = null;
  ui.clearFail = false;
  let prev = Infinity;
  for (;;) {
    ui.clearing = prev === Infinity ? '' : prev;
    draw();
    const r = await post({ action: 'practice-clear' });
    if (!r.ok) { ui.clearing = null; await failed(r); return; }
    const left = r.body.clearing && r.body.clearing.remaining;
    if (!left) { ui.clearing = null; note('Practice cleared.'); return; }
    if (left >= prev) { ui.clearing = null; ui.clearFail = true; return; }
    prev = left;
  }
});

// Reset runs in passes too: the count of photos left drops each call.
const resetAll = () => exclusive(async () => {
  if (!resetReady(ui)) return;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  ui.confirm = null;
  ui.resetText = '';
  ui.resetFail = false;
  let prev = Infinity;
  for (;;) {
    ui.resetting = prev === Infinity ? '' : prev;
    draw();
    const r = await post({ action: 'reset-all' });
    if (!r.ok) { ui.resetting = null; await failed(r); return; }
    const left = r.body.resetting && r.body.resetting.remaining;
    if (!left) { ui.resetting = null; note('Everything reset. The wall is empty.'); return; }
    if (left >= prev) { ui.resetting = null; ui.resetFail = true; return; }
    prev = left;
  }
});

// Light the Lanterns: one card's photos, fetched only when asked for.
async function loadShots(card) {
  const r = await api('POST', '/admin/lantern', { card });
  if (ui.lphotos !== card) return;
  if (r.ok) ui.lshots = r.body.photos; else { ui.lphotos = ''; note("Couldn't load the photos. Try again."); }
  draw();
}

/* A guest lit a row: a sound and a buzz the first time this phone hears of it.
   Phones only allow sound after a tap on the page, so the first tap readies it. */
let audio = null;
const heard = new Set();
function chime() {
  try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) { /* not allowed yet */ }
  if (!audio || audio.state !== 'running') return;
  [660, 880].forEach((hz, i) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.22;
    o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + 0.45);
  });
}
document.addEventListener('pointerup', () => {
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state !== 'running') audio.resume();
  } catch (e) { /* no sound on this phone */ }
});
function hearRows() {
  if (PART) return; // the booth laptop plays into the hall: no chime there
  const fresh = waitingRows(S).filter((c) => !heard.has(rowKey(c)));
  fresh.forEach((c) => heard.add(rowKey(c)));
  if (fresh.length) chime();
  // The row being checked went dark or has its prize: nothing left to check.
  if (ui.check && !waitingRows(S).some((c) => c.card === ui.check)) { ui.check = ''; ui.cshots = null; ui.bad = false; }
}

async function loadRow(card) {
  const r = await api('POST', '/admin/lantern', { card });
  if (ui.check !== card) return;
  if (r.ok) ui.cshots = r.body.photos; else { ui.check = ''; note("Couldn't load the photos. Try again."); }
  draw();
}

/* ---------- the Photos tab: lists fetched only while it is open ---------- */

let scrollBack = 0; // where the page was before a big photo or the picker covered it
const cover = () => { if (!ui.big && !ui.pick) scrollBack = scrollY; };
const uncover = () => { draw(); scrollTo(0, scrollBack); };

async function loadHidden() {
  const r = await api('POST', '/admin/photos', { list: 'hidden' });
  if (r.ok) { ui.gone = r.body.photos; ui.shown = r.body.shown; }
  else if (r.status === 403) { lock("That password didn't work."); return; }
  else { note("Couldn't load the hidden photos. Try again."); if (!ui.gone) ui.gone = 'failed'; }
  draw();
}

// What was sent for the open votes but is not in them; asked again now and then while the tab is open.
const SENT_MS = 30_000;
let sentTime = 0;
let sentRun = 0; // an older answer must not overwrite a newer one
async function loadSent() {
  const my = ++sentRun;
  sentTime = Date.now();
  const r = await api('POST', '/admin/photos', { list: 'sent' });
  if (my !== sentRun) return;
  if (r.status === 403) { lock("That password didn't work."); return; }
  if (r.ok) ui.sent = r.body.moments; else if (!ui.sent) ui.sent = 'failed';
  draw();
}

// One of the picker's lists; "all" comes a page at a time.
async function loadPick(tab) {
  const p = ui.pick;
  if (!p || p.loading[tab]) return;
  p.loading[tab] = true;
  draw();
  const r = await api('POST', '/admin/photos', { list: tab, moment: p.moment, from: tab === 'all' ? p.next || 0 : 0 });
  if (ui.pick !== p) return;
  p.loading[tab] = false;
  if (!r.ok) { note("Couldn't load the photos. Try again."); draw(); return; }
  const have = new Set((p.lists[tab] || []).map((x) => x.id));
  p.lists[tab] = [...(p.lists[tab] || []), ...r.body.photos.filter((x) => !have.has(x.id)).map((x) => ({ ...x, off: tab === 'hidden' }))];
  if (tab === 'all') p.next = r.body.next;
  if (tab === 'moment') p.phones = Object.fromEntries(r.body.current.map((x) => [x.id, x.phone]));
  if (tab === 'moment' && ui.edit) ui.edit.phones = p.phones;
  draw();
}

// The changes being made to one moment's vote. Nothing is sent until Save.
function editing(id) {
  if (ui.edit && ui.edit.moment === id) return ui.edit;
  const m = S.moments.find((x) => x.id === id);
  if (ui.edit) { note('Save or cancel your changes to ' + S.moments.find((x) => x.id === ui.edit.moment).title + ' first.'); return null; }
  if (!m || m.phase !== 'voting') return null;
  return (ui.edit = { moment: id, was: m.shortlistIds, items: m.shortlist, out: [], add: [], phones: ((ui.sent && ui.sent[id]) || {}).phones || {} });
}
const tidyEdit = () => { if (ui.edit && !ui.edit.out.length && !ui.edit.add.length) ui.edit = null; };

const saveEdit = () => exclusive(async () => {
  const e = ui.edit;
  if (!e || !nextIds(e).length) return;
  const show = e.add.filter((x) => x.off).map((x) => x.id);
  const r = await post({ action: 'edit-voting', moment: e.moment, shortlist: nextIds(e), was: e.was, show });
  if (r.ok) { ui.edit = null; note('Saved. Guests see the new photos within a minute.'); loadSent(); if (show.length) loadHidden(); return; }
  if (r.status === 409) { ui.edit = null; note('The voting changed on another phone, so this was not saved. Please check it and try again.'); await refresh(); return; }
  if (r.status === 400) {
    note(r.body && r.body.error === 'one-per-phone' ? 'Not saved: two of these came from one phone.' : "Not saved: one of these photos can't be used any more. Take it out and try again.");
    return;
  }
  await failed(r);
});

/* Add puts the photo in the vote right away. With other changes to that vote
   waiting for Save, it joins them (that is how to swap two from one phone). */
function voteAdd(arg) {
  const [id, entry] = arg.split('|');
  const m = S.moments.find((x) => x.id === id);
  const p = ui.sent && ui.sent[id] && ui.sent[id].photos.find((x) => x.id === entry);
  if (!m || !p || twinOf(m, ui, p)) return undefined;
  if (ui.edit && ui.edit.moment === id) { ui.edit.add.push(p); return undefined; }
  return exclusive(async () => {
    const r = await post({ action: 'edit-voting', moment: id, shortlist: [...m.shortlist.map((x) => x.id), entry], was: m.shortlistIds });
    if (r.ok) note('Added. Guests see it within a minute.');
    else if (r.status === 400) note("Not added: this photo can't be used any more.");
    else await failed(r);
    if (admin) await loadSent();
  });
}

/* Closes every vote and shows its winner to guests, one moment at a time. If a
   late vote makes a tie, that moment waits here for a tap and the rest carry on. */
let closeAt = 0; // when the closing page opened: a double tap must not close the votes
const closeVotes = () => exclusive(async () => {
  if (Date.now() - closeAt < 1200) return;
  const ids = closable(S).map((m) => m.id);
  const now = (id) => S.moments.find((m) => m.id === id);
  if (ids.some((id) => !outcome(now(id), ui.closing).id)) return;
  const tied = [];
  for (const id of ids) {
    if (now(id).phase === 'voting') {
      const r = await post({ action: 'close-voting', moment: id });
      if (!r.ok) { await failed(r); return; }
    }
    const winner = outcome(now(id), ui.closing).id;
    const r = winner && await post({ action: 'reveal', moment: id, winner });
    if (!winner || (r.status === 400 && r.body && r.body.error === 'pick-a-winner')) { tied.push(now(id).title); continue; }
    if (!r.ok) { await failed(r); return; }
  }
  if (tied.length) { await refresh(); note('A late vote changed ' + tied.join(', ') + '. Check the winner, then tap the button again.'); return; }
  ui.closing = null;
  note('Voting is closed. Guests see the winners within a minute.');
  scrollTo(0, 0);
});

const showHide = (action, id) => exclusive(async () => {
  const r = await post({ action, entry: id });
  if (!r.ok) { await failed(r); return; }
  if (ui.big === id) { ui.big = ''; setTimeout(() => scrollTo(0, scrollBack)); }
  await loadHidden();
  loadSent();
  const p = ui.shown.find((x) => x.id === id);
  note(action === 'hide' ? 'Hidden from guests.' : p && !p.ready ? 'Guests will see it once its preview picture is ready.' : 'Guests can see it now.');
});

/* ---------- the Lanterns tab: the cards, once the game is over ---------- */

let cardsRun = 0; // an older answer must not overwrite a newer one
async function loadCards() {
  const my = ++cardsRun;
  const r = await api('POST', '/admin/cards', {});
  if (my !== cardsRun) return;
  if (r.status === 403) { lock("That password didn't work."); return; }
  if (r.ok) ui.cards = r.body;
  else if (!ui.cards) ui.cards = 'failed';
  else note("Couldn't update the cards. Try again.");
  draw();
}

async function openCard(id) {
  const c = ui.cards.cards.find((x) => x.id === id);
  if (!c) return;
  scrollBack = scrollY;
  const ck = ui.ck = { id, name: c.name || 'A guest', squares: null, at: null };
  draw();
  scrollTo(0, 0);
  const r = await api('POST', '/admin/cards', { id });
  if (ui.ck !== ck) return;
  if (r.status === 403) { lock("That password didn't work."); return; }
  if (r.ok) { ck.squares = r.body.squares; draw(); return; }
  ui.ck = null;
  note("Couldn't load that card. Try again.");
  uncover();
}

const markSquare = (arg) => exclusive(async () => {
  const [i, ok] = arg.split('|').map(Number);
  const s = ui.ck.squares[i];
  if (s.ok === !!ok) return;
  const r = await post({ action: 'lantern-mark', entry: s.photo.id, ok: !!ok });
  if (!r.ok) { await failed(r); return; }
  s.ok = !!ok;
  const had = ui.cards.winners && ui.cards.winners.key;
  await loadCards();
  const w = ui.cards.winners;
  // The line above the buttons already says how it is marked; a note would cover them.
  note(w && !w.kept && w.key !== had ? 'Saved. This would change the winners. Close the card to choose.' : '');
});

const chooseWinners = (a) => exclusive(async () => {
  const w = ui.cards.winners;
  if (!w) return;
  const r = await post({ action: 'lantern-winners', use: a === 'use', key: w.key });
  if (!r.ok) { await failed(r); await loadCards(); return; }
  ui.ask = false;
  await loadCards();
  note(a === 'use' ? 'Saved. Guests see the new winners now.' : 'The winners stay as they are.');
});

/* ---------- taps ---------- */

const HANDLERS = {
  tab: (a) => { ui.tab = a; if (a === 'pho') { loadHidden(); loadSent(); } if (a === 'lan') loadCards(); },
  'ck-load': () => { ui.cards = null; loadCards(); },
  'ck-open': openCard,
  'ck-sq': (a) => { note(''); ui.ck.at = a === '' ? null : Number(a); draw(); scrollTo(0, 0); },
  'ck-mark': markSquare,
  'ck-win': chooseWinners,
  'ck-ask': () => { ui.ask = true; },
  // From a photo back to its card, from the card back to the list.
  'ck-close': () => { note(''); if (ui.ck.at != null) { ui.ck.at = null; draw(); scrollTo(0, 0); } else { ui.ck = null; uncover(); } },
  night: () => { ui.night = !ui.night; },
  part: (a) => { ui.part = a; if (a === 'hidden') loadHidden(); else loadSent(); },
  'load-sent': () => { ui.sent = null; loadSent(); },
  'vt-add': voteAdd,
  'load-hidden': () => { ui.gone = null; loadHidden(); },
  'ph-show': (a) => showHide('show', a),
  'ph-hide': (a) => showHide('hide', a),
  big: (a) => { cover(); ui.big = a; draw(); scrollTo(0, 0); },
  'big-close': () => { ui.big = ''; uncover(); },
  'ed-out': (a) => { const [m, id] = a.split('|'); const e = editing(m); if (e) e.out.push(id); },
  'ed-back': (a) => {
    const no = undoBlock(ui.edit, a);
    if (no) { note(no); return; }
    ui.edit.out = ui.edit.out.filter((x) => x !== a); ui.edit.add = ui.edit.add.filter((x) => x.id !== a);
    tidyEdit();
  },
  'ed-cancel': () => { ui.edit = null; },
  'ed-save': saveEdit,
  'cl-open': () => { closeAt = Date.now(); scrollBack = scrollY; ui.closing = {}; draw(); scrollTo(0, 0); },
  'cl-close': () => { ui.closing = null; uncover(); },
  'cl-pick': (a) => { const [m, id] = a.split('|'); ui.closing[m] = id; },
  'cl-go': closeVotes,
  'pk-open': (a) => {
    if (!editing(a)) return;
    cover();
    ui.pick = { moment: a, tab: 'all', lists: {}, loading: {}, next: 0, phones: {}, sel: [] };
    loadPick('moment');
    loadPick('all');
    scrollTo(0, 0);
  },
  'pk-tab': (a) => { ui.pick.tab = a; if (!ui.pick.lists[a]) loadPick(a); },
  'pk-more': () => loadPick('all'),
  'pk-tap': (a) => {
    const p = ui.pick;
    if (p.sel.some((x) => x.id === a)) { p.sel = p.sel.filter((x) => x.id !== a); return; }
    const it = p.lists[p.tab].find((x) => x.id === a);
    if (it && !blockOf(ui, it)) p.sel.push(it);
  },
  'pk-close': () => { ui.pick = null; tidyEdit(); uncover(); },
  'pk-add': () => { ui.edit.add.push(...ui.pick.sel); ui.pick = null; uncover(); },
  act: (a) => act(JSON.parse(a)),
  'reveal-go': (a) => { ui.confirm = null; return reveal(a); },
  win: (a) => { const [m, w] = a.split('|'); return reveal(m, w); },
  review: (a) => { ui.review = a || null; ui.addFor = null; if (a === 'all') ui.tab = 'run'; },
  'open-all-review': () => { ui.review = 'all'; ui.tab = 'run'; },
  'rv-adding': (a) => { ui.addFor = a || null; },
  'rv-del': (a) => { const [m, id] = a.split('|'); ui.picks[m] = (ui.picks[m] || []).filter((x) => x !== id); },
  'rv-add': (a) => { const [m, id] = a.split('|'); const p = ui.picks[m] || []; if (!p.includes(id)) p.push(id); ui.picks[m] = p; },
  'open-one': (a) => openVoting([a]),
  'open-all': (a) => openVoting(a.split(',')),
  'close-all': () => exclusive(async () => {
    for (const m of S.moments.filter((x) => x.phase === 'voting')) {
      const r = await post({ action: 'close-voting', moment: m.id });
      if (!r.ok) { await failed(r); return; }
    }
  }),
  expand: (a) => { const m = S.moments.find((x) => x.id === a); const cur = ui.open[a] != null ? ui.open[a] : m === S.moments.find((x) => x.phase !== 'revealed'); ui.open[a] = !cur; },
  confirm: (a) => { ui.confirm = a || null; if (a !== 'reset') ui.resetText = ''; },
  'lantern-photos': (a) => { ui.lphotos = a || ''; ui.lshots = null; ui.confirm = null; if (a) loadShots(a); },
  'lantern-remove': async (a) => {
    await act({ action: 'remove', entry: a });
    if (ui.lphotos) loadShots(ui.lphotos);
    if (ui.check) loadRow(ui.check);
  },
  'row-check': (a) => { ui.check = a; ui.cshots = null; ui.bad = false; ui.confirm = null; loadRow(a); scrollTo(0, 0); },
  'row-bad': (a) => { ui.bad = !!a; ui.confirm = null; },
  'row-later': (a) => { ui.later[a] = true; ui.check = ''; ui.cshots = null; ui.bad = false; },
  'row-show': async (a) => { await act({ action: 'lantern-check', card: a }); shownAt = Date.now(); },
  // Confirm appears right where Show was: a double tap must not give the prize.
  'row-give': (a) => (Date.now() - shownAt < 2500 ? undefined : act({ action: 'lantern-give', card: a })),
  'reset-all': resetAll,
  'clear-practice': clearPractice,
  name: () => { operator = ''; drawn = ''; },
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-do]');
  if (!b || b.disabled || busy && !['tab', 'ck-sq', 'ck-close'].includes(b.dataset.do)) return;
  const h = HANDLERS[b.dataset.do];
  if (!h) return;
  h(b.dataset.arg);
  draw();
});

// The RESET box: keep what's typed in ui (a redraw would lose it) and switch the button on as it matches.
document.addEventListener('input', (e) => {
  if (e.target.id !== 'reset-in') return;
  ui.resetText = e.target.value;
  const go = $('app').querySelector('[data-k="rsgo"]');
  if (go) go.disabled = !resetReady(ui);
});
document.addEventListener('keydown', (e) => {
  if (e.target.id === 'reset-in' && e.key === 'Enter' && resetReady(ui) && !busy) { e.preventDefault(); resetAll(); }
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || busy || !(ui.big || ui.pick || ui.closing || ui.ck)) return;
  HANDLERS[ui.big ? 'big-close' : ui.pick ? 'pk-close' : ui.closing ? 'cl-close' : 'ck-close']();
});

/* ---------- drawing ---------- */

function gate() {
  if (PART) { $('app').innerHTML = ''; tellStatus(gateMsg ? 'wrong' : 'password'); return; }
  const needPw = !admin;
  $('app').innerHTML = '<form class="gate" id="gate"><h1>Photo contest control</h1>' +
    (gateMsg ? '<p class="err" role="alert">' + esc(gateMsg) + '</p>' : '') +
    (needPw ? '<label for="pw">Control password</label><input id="pw" type="password" autocomplete="current-password" autocapitalize="off" required>' : '') +
    (!operator ? '<label for="op">Who\'s running this phone?</label><input id="op" type="text" maxlength="30" autocomplete="given-name" value="" required placeholder="Your name">' : '') +
    '<button class="btn primary" type="submit">Continue</button></form>';
  const first = $('pw') || $('op');
  if (first) first.focus();
  $('gate').onsubmit = (ev) => {
    ev.preventDefault();
    const pw = $('pw') && $('pw').value.trim();
    const op = $('op') && $('op').value.trim();
    if (needPw && pw) { admin = pw; store.set(PW_KEY, pw); }
    if (!operator && op) { operator = op; store.set(OP_KEY, op); }
    gateMsg = '';
    drawn = '';
    if (admin && operator) { S = null; draw(); refresh(); schedule(); } else draw();
  };
}

function banner(s) {
  if (!s.settings.practice) return '';
  let inner;
  if (ui.clearing !== null) inner = '<span>Clearing practice…' + (ui.clearing ? ' ' + ui.clearing + ' left' : '') + '</span>';
  else if (ui.confirm === 'clear') inner = '<span>Clear all practice photos, votes and results?</span><span class="btns">' +
    btn('Clear practice', { do: 'clear-practice', kind: 'dark' }) + btn('Cancel', { do: 'confirm', arg: '', kind: 'darkline', k: 'clr-no' }) + '</span>';
  else inner = (ui.clearFail ? '<span>Some practice photos couldn\'t be binned. Tap Clear practice again in a minute.</span>' : '') +
    btn('Clear practice', { do: 'confirm', arg: 'clear', kind: 'dark', k: 'clr' });
  return '<div class="practice" role="status"><b>Practice: nothing here is real. Clear practice when you\'re done.</b>' + inner + '</div>';
}

function frame(s) {
  const last = s.log[0];
  if (ui.tab === 'pho' && ui.big) return renderBig(ui);
  if (ui.tab === 'pho' && ui.pick) return renderPicker(s, ui);
  if (ui.tab === 'pho' && ui.closing) return renderClose(s, ui);
  if (ui.tab === 'lan' && ui.ck) return renderCard(ui);
  if (PART) {
    return (s.settings.practice ? '<div class="practice" role="status"><b>Practice: nothing here is real.</b></div>' : '') +
      (offline ? '<p class="off" role="status">Can\'t reach the server. Showing the last update.</p>' : '') + '<main>' + renderShowPanel(s, ui, PART) + '</main>';
  }
  const tabs = [['run', 'Run sheet'], ['lan', 'Lanterns'], ['pho', 'Photos'], ['all', 'Everything']].map(([id, l]) =>
    '<button type="button" role="tab" class="tab" data-do="tab" data-arg="' + id + '" data-k="tab:' + id + '" aria-selected="' + (ui.tab === id) + '">' + l + '</button>').join('');
  const top = '<div id="top">' + banner(s) + '<div class="bar"><span class="me">Running: <b>' + esc(operator) + '</b></span>' +
    '<button type="button" class="link" data-do="name" data-k="name">Change</button></div>' +
    '<div class="tabs" role="tablist">' + tabs + '</div>' +
    (offline ? '<p class="off" role="status">Can\'t reach the server. Showing the last update.</p>' : '') +
    rowAlert(s, ui) + '</div>';
  const lastLine = last ? '<p class="last">Last: ' + esc(last.by) + ' · ' + esc(last.what) + ' · ' + esc(clock(last.at)) + '</p>' : '';
  const view = ui.tab === 'run' ? renderRunSheet(s, ui) : ui.tab === 'lan' ? renderLanterns(s, ui) : ui.tab === 'pho' ? renderPhotos(s, ui) : renderEverything(s, ui, Date.now());
  return top + '<main role="tabpanel">' + rowCheck(s, ui) + lastLine + view + '</main>';
}

function draw() {
  if (!admin || !operator) { drawn = ''; gate(); return; }
  if (!S) { $('app').innerHTML = '<p class="loading">Loading…</p>'; drawn = ''; return; }
  // Typing RESET: a redraw would replace the box and close the phone's keyboard. Catch up after.
  if (document.activeElement && document.activeElement.id === 'reset-in') return;
  // Signed photo links change on every poll; leave them out so an unchanged screen isn't redrawn.
  hearRows();
  // A big photo or the picker isn't redrawn by a poll: a playing video would start over.
  const ck = ui.tab === 'lan' && ui.ck;
  const sig = JSON.stringify([ck ? 0 : ui.tab === 'pho' ? photosState(S, ui) : S, ui, offline, operator, ck || ui.tab === 'pho' ? 0 : Math.floor(Date.now() / 60000)], (k, v) => (k === 'copy' || k === 'orig' || k === 'phones') ? undefined : v);
  tellStatus('ready');
  if (sig === drawn) return;
  drawn = sig;
  const was = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.k;
  $('app').innerHTML = frame(S);
  if (was) { const n = $('app').querySelector('[data-k="' + CSS.escape(was) + '"]'); if (n && !n.disabled) n.focus({ preventScroll: true }); }
  if (was === 'rs' && $('reset-in')) $('reset-in').focus(); // just tapped Reset everything: straight to the RESET box
}

/* ---------- polling ---------- */

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (!document.hidden && admin && operator && !busy) await refresh();
    schedule();
  }, POLL_MS);
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && admin && operator && !busy) { refresh(); schedule(); }
});

if (PART) {
  document.body.classList.add('inshow');
  const size = () => tell({ height: Math.ceil(document.body.getBoundingClientRect().height) });
  new ResizeObserver(size).observe(document.body);
  addEventListener('message', (e) => {
    const pw = e.source === window.parent && e.data && e.data.tjControlPassword;
    if (typeof pw !== 'string' || !pw || pw === admin) return;
    if (typeof e.data.tjName === 'string' && e.data.tjName.trim()) operator = e.data.tjName.trim().slice(0, 30); // a phone remote says who is tapping
    admin = pw; gateMsg = ''; told = ''; S = null; drawn = '';
    draw(); refresh();
  });
  addEventListener('keydown', (e) => {
    if (!['ArrowRight', 'PageDown', 'ArrowLeft', 'PageUp', 'b', 'B', '.', 'm', 'M', 'p', 'P', 'l', 'L'].includes(e.key)) return;
    e.preventDefault();
    tell({ key: e.key });
  });
  document.addEventListener('click', (e) => { if (e.detail) tell({ done: true }); }); // a mouse click, not the keyboard
}

draw();
if (admin && operator) refresh();
schedule();
