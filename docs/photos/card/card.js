/* tomyjeyan.com/photos/card: Light the Lanterns, the photo card game.
   The password, your name, then your own card.

     ../lib/card.js    the prompts, each guest's card, the lines (tested)
     ../lib/vault.js    the offline password check, read from /photos/
     ../upload.js       sending, shared with /photos/, and "Sent from this phone"

   A square's photo is a plain share as far as the Worker is concerned: it goes
   to the couple's Drive and the live wall like any other, named
   "Light the Lanterns - <square> - <file>". Each upload also
   says which square it is for, and the Worker ranks from that: the first five
   guests to light a row win, and so does the guest with the most lanterns. Once
   a row is lit the card asks for its place (/lanterns). The card and which squares are filled live on
   this phone, under the card's seed, so a reload brings them back. */

import { apiBase, call, norm } from '../lib/api.js';
import { deviceId } from '../lib/contest-ui.js';
import { vaultFromHtml, openVault } from '../lib/vault.js';
import { createUploader } from '../upload.js';
import { SIZE, FREE, promptOf, cardFor, seedOf, cardNo, lineState, cardFileName, placeMessage } from '../lib/card.js';

const PW_KEY = 'tj-photos-pw';     // shared with /photos/: one unlock for both
const NAME_KEY = 'tj-photos-name'; // shared with /photos/
const CARD_KEY = (seed) => 'tj-lanterns-' + seed;
const LETTERS = 'LIGHT';
const SQUARES = SIZE * SIZE - 1;

const $ = (id) => document.getElementById(id);
const lock = $('lock'), pwIn = $('pw'), unlockBtn = $('unlock'), pwErr = $('pw-err');
const nameForm = $('namestep'), guestIn = $('guest'), guestErr = $('guest-err');
const play = $('play'), grid = $('grid'), score = $('score'), closedNote = $('closed');
const sheet = $('sheet'), inPhoto = $('in-photo'), inPick = $('in-pick');
const cheer = $('cheer');

const base = apiBase(location);
const ICON_CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

/* localStorage can throw (private mode, blocked site data): fall back to memory. */
function safeStorage() {
  try {
    localStorage.setItem('tj-photos-t', '1');
    localStorage.removeItem('tj-photos-t');
    return localStorage;
  } catch (e) {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
  }
}
const store = safeStorage();
const device = deviceId(store);

let password = '';
let sendingOpen = false;
let name = '';
let seed = 0;
let card = [];          // 25 prompt ids, FREE in the middle
let rec = null;         // this card's saved state: {squares: {idx: Square}, seen}
let openIdx = -1;       // the square whose sheet is open
let restored = false;
const bound = new Map(); // local id → {seed, idx}, for squares sent during this visit
let pending = null;      // the square add() is about to send for

/* Square = {local, state: 'sending'|'sent'|'failed', thumb|null, kind} */

function loadRec(s) {
  try {
    const v = JSON.parse(store.getItem(CARD_KEY(s)));
    if (v && typeof v === 'object' && v.squares && typeof v.squares === 'object') return { seen: 0, ...v };
  } catch (e) { /* fall through */ }
  return { squares: {}, seen: 0 };
}
function saveRec(s, r) {
  try { store.setItem(CARD_KEY(s), JSON.stringify(r)); } catch (e) { /* full: the card just won't survive a reload */ }
}

/* ---------- the uploader, shared with /photos/ ---------- */

const uploader = createUploader({
  base, device, storage: store,
  getPassword: () => password,
  getGuest: () => name,
  list: $('sent'), section: $('sent-sec'), tally: $('tally'), announce: $('announce'),
  titleOf: () => '',
  onItem,
});

/* Every change to an upload in the list comes through here, progress included. */
function onItem(it, prog) {
  let where = bound.get(it.local);
  if (!where && pending && it.state === 'sending') {
    where = pending;
    bound.set(it.local, where);
    pending = null;
    const r = where.seed === seed ? rec : loadRec(where.seed);
    r.squares[where.idx] = { local: it.local, state: 'sending', thumb: where.thumb || null, kind: it.kind };
    saveRec(where.seed, r);
  }
  if (!where && rec) {
    // From an earlier visit: is it one of this card's squares?
    const idx = Object.keys(rec.squares).find((k) => rec.squares[k].local === it.local);
    if (idx != null) where = { seed, idx: Number(idx) };
  }
  if (!where) return;

  const r = where.seed === seed ? rec : loadRec(where.seed);
  const sq = r.squares[where.idx];
  if (!sq || sq.local !== it.local) return; // the square has a newer photo since
  let changed = false;
  if (it.state === 'removed') {
    delete r.squares[where.idx];
    changed = true;
  } else {
    const state = it.state === 'sent' ? 'sent' : it.state === 'failed' ? 'failed' : 'sending';
    if (sq.state !== state) { sq.state = state; changed = true; }
    if (!sq.thumb && it.thumb) { sq.thumb = it.thumb; changed = true; }
  }
  if (changed) saveRec(where.seed, r);
  if (where.seed === seed) {
    renderSquare(where.idx, prog);
    if (changed) updateScore(true);
  }
}

/* A sharper picture for the square than the list's 96 px thumb: a 220 px
   square crop. Photos only; a video uses the list's thumb, a still frame. */
async function makeThumb(file) {
  if (!/^image\//.test(file.type || '') || !window.createImageBitmap) return null;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const s = Math.min(bmp.width, bmp.height), N = 220;
    const c = document.createElement('canvas');
    c.width = c.height = N;
    c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, N, N);
    if (bmp.close) bmp.close();
    return c.toDataURL('image/jpeg', 0.72);
  } catch (e) {
    return null;
  }
}

/* The same file under a name that says which square it was for. */
function renamed(file, newName) {
  try { return new File([file], newName, { type: file.type, lastModified: file.lastModified }); } catch (e) { return file; }
}

function send(file) {
  const idx = openIdx;
  closeSheet();
  if (idx < 0 || !sendingOpen) return;
  const p = promptOf(card[idx]);
  const here = { seed, idx, thumb: null };
  pending = here;
  const local = uploader.add(renamed(file, cardFileName(p, file.name)), '', idx);
  pending = null;
  if (!bound.has(local)) bound.set(local, here);
  focusSquare(idx);
  makeThumb(file).then((thumb) => {
    if (!thumb) return;
    const r = here.seed === seed ? rec : loadRec(here.seed);
    const sq = r.squares[idx];
    if (!sq || sq.local !== local) return;
    sq.thumb = thumb;
    saveRec(here.seed, r);
    if (here.seed === seed) renderSquare(idx);
  });
}

[inPhoto, inPick].forEach((inp) => {
  inp.addEventListener('change', () => {
    const f = inp.files && inp.files[0];
    inp.value = ''; // so the same photo can be picked again
    if (f) send(f);
  });
});

/* ---------- the card ---------- */

const pos = (idx) => LETTERS[idx % SIZE] + (Math.floor(idx / SIZE) + 1);
const CENTER = Math.floor((SIZE * SIZE) / 2);

function buildGrid() {
  grid.innerHTML = '';
  card.forEach((id, idx) => {
    const li = document.createElement('li');
    if (id === FREE) {
      li.innerHTML = '<div class="sq free" role="img" aria-label="Free square"><span class="lb">T &amp; J<small>Free</small></span></div>';
    } else {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sq';
      b.setAttribute('data-idx', idx);
      b.innerHTML = '<span class="lb"></span>';
      b.querySelector('.lb').textContent = promptOf(id).label;
      b.addEventListener('click', () => openSheet(idx));
      li.appendChild(b);
    }
    grid.appendChild(li);
  });
  card.forEach((id, idx) => { if (id !== FREE) renderSquare(idx); });
}

function renderSquare(idx, prog) {
  const b = grid.querySelector('[data-idx="' + idx + '"]');
  if (!b) return;
  const sq = rec.squares[idx];
  const label = promptOf(card[idx]).label;
  const state = sq ? sq.state : '';
  b.setAttribute('data-state', state);
  b.classList.toggle('has', !!(sq && sq.thumb));

  let img = b.querySelector('img');
  if (sq && sq.thumb) {
    if (!img) { img = new Image(); img.alt = ''; b.insertBefore(img, b.firstChild); }
    if (img.getAttribute('src') !== sq.thumb) img.src = sq.thumb;
  } else if (img) {
    img.remove();
  }

  let badge = b.querySelector('.badge');
  if (sq) {
    if (!badge) { badge = document.createElement('span'); badge.className = 'badge'; badge.setAttribute('aria-hidden', 'true'); b.appendChild(badge); }
    const want = state === 'sent' ? ICON_CHECK : state === 'failed' ? '!' : '';
    if (badge.getAttribute('data-for') !== state) { badge.setAttribute('data-for', state); badge.innerHTML = want; }
  } else if (badge) {
    badge.remove();
  }

  let bar = b.querySelector('.prog');
  if (state === 'sending' && prog && prog.frac != null) {
    if (!bar) { bar = document.createElement('span'); bar.className = 'prog'; bar.setAttribute('aria-hidden', 'true'); b.appendChild(bar); }
    bar.style.width = Math.round(prog.frac * 100) + '%';
  } else if (bar && state !== 'sending') {
    bar.remove();
  }

  const said = { sent: 'Sent', sending: 'Sending', failed: "Didn't send, tap to try again" }[state] || 'Not caught yet';
  b.setAttribute('aria-label', pos(idx) + ': ' + label.replace(/\u00AD/g, '') + '. ' + said + '.');
}

function updateScore(mayCheer) {
  const done = Object.keys(rec.squares).filter((k) => rec.squares[k].state === 'sent').map(Number);
  const st = lineState(done);
  const onLine = new Set(st.lines.flat());
  grid.querySelectorAll('.sq').forEach((el) => {
    const idx = el.hasAttribute('data-idx') ? Number(el.getAttribute('data-idx')) : CENTER;
    el.classList.toggle('line', onLine.has(idx));
  });
  const n = done.length;
  const k = st.lines.length;
  score.classList.toggle('big', k > 0);
  score.textContent = st.full ? 'Every lantern lit! All ' + SQUARES + ' caught.'
    : k > 0 ? (k === 1 ? 'A row lit!' : k + ' rows lit!') + ' ' + n + ' of ' + SQUARES + ' squares'
    : n === 0 ? 'Tap any square to start.'
    : n + ' of ' + SQUARES + ' squares caught';

  // When this phone lit its first row, for claiming the prize. A row undone
  // (a photo removed) forgets it; lighting one again sets a new time.
  if (k > 0 && !rec.rowAt) { rec.rowAt = Date.now(); saveRec(seed, rec); }
  if (k === 0 && rec.rowAt) { delete rec.rowAt; saveRec(seed, rec); }
  if (!rec.rowAt && place && !place.given) { place = null; placeRows = -1; placeSeq++; } // the row went dark
  renderPlace();
  if (rec.rowAt && (mayCheer ? k !== placeRows : !place)) { placeRows = k; askPlace(); }

  // Celebrate a new line (or the full card) once, not again on every reload.
  const level = st.full ? 100 : k;
  if (mayCheer && level > (rec.seen || 0)) showCheer(st.full, k);
  if (level !== (rec.seen || 0)) { rec.seen = level; saveRec(seed, rec); }
}

/* ---------- your place on the leaderboard ---------- */

let place = null;      // the Worker's last answer for this card, or null
let placeRows = -1;    // the rows lit when we last asked
let placeSeq = 0;

function askPlace() {
  const my = ++placeSeq;
  call(base, 'POST', '/lanterns', { json: { device, guest: name }, password, timeout: 8000 }).then((r) => {
    if (my !== placeSeq) return;
    if (r.ok && typeof r.body.left === 'number') place = r.body;
    renderPlace();
  });
}

/* → {title, text}: what a phone with a lit row is told. Without an answer (no
   signal) it falls back to showing the coordinator the time it has itself. */
function renderPlace() {
  const rowat = $('rowat');
  rowat.hidden = !rec.rowAt && !(place && place.place);
  if (rowat.hidden) return;
  const m = placeMessage(place, clock((place && place.rowAt) || rec.rowAt));
  rowat.innerHTML = '<b></b> <span></span>';
  rowat.querySelector('b').textContent = m.title;
  rowat.querySelector('span').textContent = m.text;
  if (!cheer.hidden && cheer.dataset.kind === 'row') { $('cheer-t').textContent = m.title; $('cheer-p').textContent = m.text; }
}

function showCard(newName) {
  place = null;
  placeRows = -1;
  placeSeq++;
  name = newName.trim();
  seed = seedOf(name);
  card = cardFor(name);
  rec = loadRec(seed);
  // An upload from an earlier visit that never finished can't resume (the
  // file is gone): it shows as not sent, ready to pick again.
  Object.keys(rec.squares).forEach((k) => {
    const sq = rec.squares[k];
    if (sq.state === 'sending' && !bound.has(sq.local)) sq.state = 'failed';
  });
  saveRec(seed, rec);
  $('who').textContent = name;
  $('cardno').textContent = cardNo(seed);
  nameForm.hidden = true;
  play.hidden = false;
  buildGrid();
  updateScore(false);
  if (!restored) { restored = true; uploader.restore(); }
}

/* ---------- one square's sheet ---------- */

function openSheet(idx) {
  openIdx = idx;
  const p = promptOf(card[idx]);
  const sq = rec.squares[idx];
  $('sheet-pos').textContent = 'square ' + pos(idx);
  $('sheet-t').textContent = p.label.replace(/\u00AD/g, '');
  $('sheet-ask').textContent = p.ask;
  const prev = $('sheet-prev');
  prev.innerHTML = '';
  prev.hidden = !(sq && sq.thumb);
  if (sq && sq.thumb) { const img = new Image(); img.alt = 'Your photo for this square'; img.src = sq.thumb; prev.appendChild(img); }

  const note = $('sheet-note');
  let msg = '';
  if (!sendingOpen) msg = 'Sending opens on our wedding day, December 27.';
  else if (sq && sq.state === 'sent') msg = 'Sent ✓ Send another to swap the picture on your card. We keep both.';
  else if (sq && sq.state === 'sending') msg = 'Still sending this one. Keep this page open.';
  else if (sq && sq.state === 'failed') msg = "That one didn't send. Pick it again, or tap Try again under Sent from this phone.";
  note.textContent = msg;
  note.hidden = !msg;
  $('photo-t').textContent = sq && sq.state === 'sent' ? 'Take a new photo' : 'Take a photo';
  [inPhoto, inPick].forEach((inp) => { inp.disabled = !sendingOpen; });
  sheet.querySelector('.shoot').classList.toggle('closed', !sendingOpen);

  if (sheet.showModal) sheet.showModal(); else sheet.setAttribute('open', '');
  $('sheet-close').focus();
}

function closeSheet() {
  const idx = openIdx;
  openIdx = -1;
  if (sheet.open) { if (sheet.close) sheet.close(); else sheet.removeAttribute('open'); }
  return idx;
}
function focusSquare(idx) {
  const b = grid.querySelector('[data-idx="' + idx + '"]');
  if (b) b.focus({ preventScroll: true });
}

$('sheet-close').addEventListener('click', () => { const idx = closeSheet(); if (idx >= 0) focusSquare(idx); });
sheet.addEventListener('click', (e) => { if (e.target === sheet) { const idx = closeSheet(); if (idx >= 0) focusSquare(idx); } });
// Escape closes a modal dialog by itself. The sheet stays open while the
// camera or gallery is up, so send() still knows the square when it runs.
sheet.addEventListener('close', () => {
  const idx = openIdx;
  openIdx = -1;
  if (idx >= 0 && document.activeElement === document.body) focusSquare(idx);
});

/* ---------- a row lit! ---------- */

function clock(t) {
  try { return new Date(t).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' }); } catch (e) { return new Date(t).toTimeString().slice(0, 5); }
}

let cheerFrom = null;
function showCheer(full, k) {
  const row = !full && k === 1;
  const m = row ? placeMessage(place, clock(rec.rowAt || Date.now())) : null;
  cheer.dataset.kind = row ? 'row' : '';
  $('cheer-t').textContent = full ? 'Every lantern lit!' : row ? m.title : 'Another row lit!';
  $('cheer-p').textContent = full
    ? 'You caught all ' + SQUARES + '. Thank you for every one of them!'
    : row ? m.text
    : k + ' rows lit. Keep going: one prize goes to the most lanterns lit.';
  cheerFrom = document.activeElement;
  cheer.hidden = false;
  $('cheer-ok').focus();
}
function hideCheer() {
  cheer.hidden = true;
  if (cheerFrom && cheerFrom.focus) cheerFrom.focus({ preventScroll: true });
}
$('cheer-ok').addEventListener('click', hideCheer);
cheer.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideCheer(); });

/* ---------- is sending open? (same check as /photos/) ---------- */

let pingTimer = 0;
let pingFailed = false;
function checkOpen() {
  clearTimeout(pingTimer);
  return call(base, 'GET', '/ping', { password, timeout: 8000 }).then((r) => {
    sendingOpen = r.ok && r.body.drive === true;
    closedNote.hidden = sendingOpen;
    pingFailed = !r.ok && r.status !== 403;
    if (pingFailed && !document.hidden) pingTimer = setTimeout(checkOpen, 15000);
  });
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && pingFailed && password) checkOpen();
  if (!document.hidden && rec && rec.rowAt && !play.hidden) askPlace();
});

/* ---------- your name ---------- */

function askName() {
  play.hidden = true;
  nameForm.hidden = false;
  guestIn.focus();
}
nameForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const v = guestIn.value.trim();
  if (!v) {
    guestErr.textContent = 'Type your name to get your card.';
    guestIn.setAttribute('aria-invalid', 'true');
    guestIn.focus();
    return;
  }
  try { store.setItem(NAME_KEY, v); } catch (x) { /* no storage */ }
  showCard(v);
  play.focus({ preventScroll: true });
});
guestIn.addEventListener('input', () => {
  if (guestErr.textContent) { guestErr.textContent = ''; guestIn.removeAttribute('aria-invalid'); }
});
$('notme').addEventListener('click', () => {
  guestIn.value = '';
  askName();
});

/* ---------- the password ---------- */

/* The vault lives in /photos/ (tools/set_photo_album.py writes it there).
   Fetched again on the next try if the first fetch failed. */
let vaultP = null;
function getVault() {
  if (!vaultP) {
    vaultP = fetch('../', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.text() : ''))
      .then(vaultFromHtml)
      .catch(() => null)
      .then((v) => { if (!v) vaultP = null; return v; });
  }
  return vaultP;
}

function afterUnlock(pw) {
  password = norm(pw);
  lock.hidden = true;
  checkOpen();
  let saved = '';
  try { saved = store.getItem(NAME_KEY) || ''; } catch (e) { /* no storage */ }
  guestIn.value = saved;
  if (saved.trim()) showCard(saved);
  else askName();
}

lock.addEventListener('submit', (e) => {
  e.preventDefault();
  const pw = pwIn.value;
  if (!norm(pw)) {
    pwErr.textContent = 'Type the password from the photo card at your table.';
    pwIn.setAttribute('aria-invalid', 'true');
    pwIn.focus();
    return;
  }
  unlockBtn.disabled = true;
  unlockBtn.textContent = 'Checking…';
  getVault().then((v) => {
    if (!v) return Promise.reject(new Error('offline'));
    return openVault(v, pw);
  }).then(() => {
    try { store.setItem(PW_KEY, norm(pw)); } catch (x) { /* no storage */ }
    afterUnlock(pw);
  }, (x) => {
    unlockBtn.disabled = false;
    unlockBtn.textContent = 'Unlock';
    pwIn.setAttribute('aria-invalid', 'true');
    pwErr.textContent = x && x.message === 'unsupported' ? "This browser can't check the password. Try Chrome or Safari."
      : x && x.message === 'offline' ? "Couldn't check the password just now. Check your signal and try again."
      : "That's not quite it. Check the photo card at your table and try again.";
    pwIn.select();
  });
});
pwIn.addEventListener('input', () => {
  if (pwErr.textContent) { pwErr.textContent = ''; pwIn.removeAttribute('aria-invalid'); }
});

/* Unlocked on /photos/ or here before? Skip the password. */
let savedPw = null;
try { savedPw = store.getItem(PW_KEY); } catch (e) { /* no storage */ }
if (savedPw) {
  getVault().then((v) => (v ? openVault(v, savedPw) : Promise.reject(new Error('offline')))).then(
    () => afterUnlock(savedPw),
    (x) => { if (!x || x.message !== 'offline') { try { store.removeItem(PW_KEY); } catch (y) { /* no storage */ } } },
  );
}
