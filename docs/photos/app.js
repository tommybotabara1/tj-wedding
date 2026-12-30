/* tomyjeyan.com/photos: the gallery, open to anyone, and the uploader, which
   asks for a name and the password.

     lib/        small tested pieces (api, sent list, small copy, labels)
     upload.js   sending files and the "Sent from this phone" list
     gallery.js  the winners, the top five, every photo, the viewer
   Uploads go straight to the couple's Google Drive through the Worker at
   upload.tomyjeyan.com; no Google sign-in for the guest. */

import { apiBase, call, norm } from './lib/api.js';
import { deviceId } from './lib/contest-ui.js';
import { createUploader } from './upload.js';
import { createGallery } from './gallery.js?v=10';

const KEY = 'tj-photos-pw';
const NAME_KEY = 'tj-photos-name';
const $ = (id) => document.getElementById(id);

const form = $('lock');
const input = $('pw');
const btn = $('unlock');
const err = $('pw-err');
const guest = $('guest');
const guestErr = $('guest-err');
const panel = $('send-panel');
const moment = $('moment');
const pick = $('in-pick');
const shoot = $('shoot');
const upSoon = $('up-soon');
const tip = $('tip');

const base = apiBase(location);
let password = '';
let vault = {};
try { vault = JSON.parse($('vault').textContent); } catch (e) { /* no vault: unlock will refuse */ }

function bytes(b64) {
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/* Resolves for the right password, rejects for a wrong one (AES-GCM refuses to
   decrypt with the wrong key). What's inside the vault no longer matters: it is
   only the password check. */
function open(pw) {
  const subtle = window.crypto && window.crypto.subtle;
  if (!subtle || !vault.ct) return Promise.reject(new Error('unsupported'));
  return subtle.importKey('raw', new TextEncoder().encode(norm(pw)), 'PBKDF2', false, ['deriveKey'])
    .then((k) => subtle.deriveKey(
      { name: 'PBKDF2', salt: bytes(vault.salt), iterations: vault.iter, hash: 'SHA-256' },
      k, { name: 'AES-GCM', length: 256 }, false, ['decrypt']))
    .then((key) => subtle.decrypt({ name: 'AES-GCM', iv: bytes(vault.iv) }, key, bytes(vault.ct)));
}

/* ---------- your name ---------- */

try { guest.value = localStorage.getItem(NAME_KEY) || ''; } catch (e) { /* no storage */ }
guest.addEventListener('change', () => {
  try { localStorage.setItem(NAME_KEY, guest.value.trim()); } catch (e) { /* no storage */ }
});
/* ---------- the pieces ---------- */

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
const getPassword = () => password;
const getGuest = () => guest.value.trim();

const gallery = createGallery({ base, device, getPassword, $, onTitles: () => uploader.refreshTitles(), onMoments: fillMoments, onEntry: enter });

const uploader = createUploader({
  base, device, storage: store, getPassword, getGuest,
  list: $('sent'), section: $('sent-sec'), tally: $('tally'), announce: $('announce'),
  titleOf: (id) => gallery.titleOf(id),
});

/* A name is a must: without one the gallery picker doesn't open. */
function needName() {
  const missing = !getGuest();
  guestErr.textContent = missing ? 'Please add your name so we know who to thank.' : '';
  if (missing) guest.setAttribute('aria-invalid', 'true'); else guest.removeAttribute('aria-invalid');
  return missing;
}
guest.addEventListener('input', () => { if (guestErr.textContent && getGuest()) needName(); });

// The label's tap lands here too, so this stops both.
pick.addEventListener('click', (e) => {
  if (needName()) { e.preventDefault(); guest.focus(); }
});
pick.addEventListener('change', () => {
  Array.prototype.slice.call(pick.files || []).forEach((f) => uploader.add(f, moment.value));
  pick.value = ''; // so the same photo can be picked again
});

const send = $('send');
function openPanel(open) {
  panel.hidden = !open;
  send.setAttribute('aria-expanded', String(open));
}
send.addEventListener('click', () => openPanel(panel.hidden));

/* The moments still taking entries. A poll repeats this, so keep the choice. */
function hintMoment() { $('moment-hint').hidden = !moment.value; }
function fillMoments(moments) {
  const open = moments.filter((m) => m.accepting);
  const key = open.map((m) => m.id).join();
  if (moment.dataset.key === key) return;
  moment.dataset.key = key;
  const was = moment.value;
  moment.replaceChildren(moment.options[0], ...open.map((m) => new Option(m.title, m.id)));
  moment.value = open.some((m) => m.id === was) ? was : '';
  $('moment-f').hidden = !open.length;
  hintMoment();
}
moment.addEventListener('change', hintMoment);

/* "Send your entry" under a moment: the send form, with that moment chosen. */
function enter(id) {
  moment.value = id;
  hintMoment();
  openPanel(true);
  panel.scrollIntoView({ block: 'start' });
  (!getGuest() ? guest : password ? pick : input).focus({ preventScroll: true });
}

/* Is sending open? Until the Worker is set up (or if it can't reach Drive),
   the buttons rest as placeholders and say when to come back. */
let pingTimer = 0;
let pingFailed = false;
function checkOpen() {
  clearTimeout(pingTimer);
  return call(base, 'GET', '/ping', { password, timeout: 8000 }).then((r) => {
    const open = r.ok && r.body.drive === true;
    shoot.classList.toggle('closed', !open);
    pick.disabled = !open;
    upSoon.hidden = open;
    tip.hidden = !open;
    // A failed ping (no signal at unlock, the Worker restarting) must not leave
    // the buttons dead for the whole night: ask again every 15 s while visible.
    pingFailed = !r.ok && r.status !== 403;
    if (pingFailed && !document.hidden) pingTimer = setTimeout(checkOpen, 15000);
  });
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && pingFailed && password) checkOpen();
});

function unlock(pw) {
  password = norm(pw);
  $('pw-step').hidden = true;
  $('pick-step').hidden = false;
  uploader.restore();
  return checkOpen();
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const noName = needName();
  if (password) return; // past this step already: Enter in the name box
  const pw = input.value;
  const noPw = !norm(pw);
  if (noPw) {
    err.textContent = 'Please type the password. Forgot it? Message Tommy or Jeyan.';
    input.setAttribute('aria-invalid', 'true');
  }
  if (noName || noPw) { (noName ? guest : input).focus(); return; }
  btn.disabled = true;
  btn.textContent = 'Checking…';
  open(pw).then(() => {
    try { localStorage.setItem(KEY, norm(pw)); } catch (x) { /* no storage */ }
    unlock(pw);
    pick.focus({ preventScroll: true });
  }, (x) => {
    btn.disabled = false;
    btn.textContent = 'Continue';
    input.setAttribute('aria-invalid', 'true');
    err.textContent = x && x.message === 'unsupported'
      ? "This browser can't check the password. Try Chrome or Safari."
      : "That's not quite it. Message Tommy or Jeyan and we'll give it to you.";
    input.select();
  });
});
input.addEventListener('input', () => {
  if (err.textContent) { err.textContent = ''; input.removeAttribute('aria-invalid'); }
});

gallery.load();

/* Coming back to add more? Skip the password if it worked here before. */
let saved = null;
try { saved = localStorage.getItem(KEY); } catch (e) { /* no storage */ }
if (saved) {
  open(saved).then(() => unlock(saved), () => {
    try { localStorage.removeItem(KEY); } catch (x) { /* no storage */ }
  });
}
