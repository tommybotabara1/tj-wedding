/* The big screen: wall, a moment's shortlist, or its winner, and the Light the
   Lanterns leaderboard and its winner. Polls GET /screen
   every 5 s, keeps the last good state when the network drops, and preloads
   photos before swapping them in. */
import { apiBase, norm, call, mediaUrl } from '../lib/api.js';

const PW_KEY = 'tj-photos-pw';
const POLL_MS = 5000;
const ROTATE_MS = 8000;
const VIDEO_MAX_MS = 30000; // a long video gives way to the next photo after this
const FEATURED = 12;
const GRID = 12;
const BASE = apiBase(location);

/* Inside the LED show (docs/show-r8m3) this page runs in a frame. The show hands it
   the guests' password and is told how it is doing, so nobody has to touch the wall.
   ?vote=1-3 makes it show the photos up for voting in moments 1 to 3, in turn, while
   voting is open. A shortlist or winner the operator puts up for those moments wins. */
const EMBED = window.parent !== window;
const VOTE = (/^(\d)-(\d)$/.exec(new URLSearchParams(location.search).get('vote') || '') || []).slice(1).map(Number);
const VOTE_MS = 12000;
/* ?show=wall or ?show=lanterns: the show's Photo wall and Leaderboard buttons. That view
   stays up until the operator puts something new on the big screen, and a guest's row
   being checked always comes through. Nothing changes for any other screen. */
const FORCE = EMBED && { wall: 'wall', lanterns: 'lanterns' }[new URLSearchParams(location.search).get('show')];
const tell = (status) => { if (EMBED) window.parent.postMessage({ tjPhotos: status }, '*'); };

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const store = {
  get() { try { return localStorage.getItem(PW_KEY) || ''; } catch (e) { return ''; } },
  set(v) { try { localStorage.setItem(PW_KEY, v); } catch (e) { /* private mode */ } },
  del() { try { localStorage.removeItem(PW_KEY); } catch (e) { /* ignore */ } },
};

let password = store.get();
let failures = 0;
let state = null;       // last good /screen body
let shownKey = '';      // what the stage is showing
let rotateIdx = 0;
let rotateTimer = 0;
let playingId = '';     // the video in the wall's big spot: it stays there while it plays
let pollTimer = 0;
let polling = false;
let feed = null;        // last good /screen body, before the voting turn is worked out
let contest = null;     // last good /contest body (voting cues only)

/* ---------- scale the 1920x1080 stage to the window ---------- */
function fit() {
  stage.style.setProperty('--s', Math.min(innerWidth / 1920, innerHeight / 1080));
}
addEventListener('resize', fit);
fit();

/* ---------- small DOM helpers ---------- */
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function qrBox(cls) {
  const d = el('div', cls);
  const i = document.createElement('img');
  i.src = 'qr.svg';
  i.alt = 'QR code for tomyjeyan.com/photos';
  d.appendChild(i);
  return d;
}
const src = (u) => mediaUrl(BASE, u);

function tile(item, opts) {
  opts = opts || {};
  const t = el('figure', 'tile');
  if (opts.video && item.kind === 'video') {
    const v = document.createElement('video');
    v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true;
    v.setAttribute('muted', '');
    v.dataset.id = item.id;
    v.poster = src(item.copy);
    v.src = src(item.orig);
    t.appendChild(v);
    v.play().catch(() => {});
  } else {
    const i = document.createElement('img');
    i.src = src(item.copy);
    i.alt = '';
    t.appendChild(i);
    if (item.kind === 'video') t.appendChild(el('span', 'play'));
  }
  if (item.n && !opts.video) t.appendChild(el('span', 'num', String(item.n)));
  if (opts.caption !== false) {
    const c = el('figcaption', 'cap', item.guest || '');
    if (item.moment) c.appendChild(el('small', '', item.moment));
    t.appendChild(c);
  }
  return t;
}

/* Wait for every image, but never hold the screen hostage to a slow one. */
function preload(urls) {
  return Promise.all(urls.map((u) => new Promise((res) => {
    const i = new Image();
    i.onload = i.onerror = () => res();
    setTimeout(res, 8000);
    i.src = u;
  })));
}

/* ---------- renderers ---------- */
function renderWall() {
  const items = state.wall || [];
  const root = el('section', 'mode');
  root.id = 'wall';
  if (!items.length) {
    root.appendChild(el('p', 'empty', 'Photos from tonight will appear here'));
  } else {
    const feat = items.slice(0, FEATURED);
    rotateIdx = rotateIdx % feat.length;
    const f = tile(feat[rotateIdx], { video: feat[rotateIdx].id !== playingId }); // already playing: draw() keeps the one that's up
    const v = f.querySelector('video');
    if (v) v.loop = false; // when it ends, the wall moves on
    f.classList.add('feature');
    root.appendChild(f);
    const grid = el('div', 'grid');
    items.filter((x) => x.id !== feat[rotateIdx].id).slice(0, GRID).forEach((x) => grid.appendChild(tile(x)));
    root.appendChild(grid);
  }
  const corner = el('div', 'corner');
  corner.appendChild(qrBox('qr'));
  const txt = el('div');
  txt.appendChild(el('p', 'tag', '#SoaringWithTJ'));
  txt.appendChild(el('p', 'share', 'Share yours at tomyjeyan.com/photos'));
  corner.appendChild(txt);
  root.appendChild(corner);
  return root;
}

function renderShortlist() {
  const m = state.moment;
  const root = el('section', 'mode');
  root.id = 'shortlist';
  const head = el('div', 'head');
  head.appendChild(el('p', 'kicker', 'Vote for your favourite'));
  head.appendChild(el('h1', 'big', m.title));
  root.appendChild(head);
  const row = el('div', 'row');
  m.shortlist.forEach((x) => row.appendChild(tile(x)));
  root.appendChild(row);
  const foot = el('div', 'foot');
  foot.appendChild(qrBox('qr'));
  const txt = el('div');
  txt.appendChild(el('p', 'vote', 'Vote now at tomyjeyan.com/photos'));
  if (m.votes != null) txt.appendChild(el('p', 'count', m.votes === 1 ? '1 vote so far' : m.votes + ' votes so far'));
  foot.appendChild(txt);
  root.appendChild(foot);
  return root;
}

function renderWinner() {
  const m = state.moment;
  const root = el('section', 'mode');
  root.id = 'winner';
  const head = el('div', 'head');
  head.appendChild(el('h1', 'big', 'Winner · ' + m.title));
  root.appendChild(head);
  if (m.winner) {
    root.appendChild(tile(m.winner, { video: true, caption: false }));
    root.appendChild(el('p', 'name', m.winner.guest || ''));
  } else {
    root.appendChild(el('p', 'none', 'No entries for this one.'));
  }
  return root;
}

/* ---------- Light the Lanterns ---------- */
const clock = (t) => new Date(t).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' }).toUpperCase();

function boardRow(no, name, value) {
  const li = el('li', name ? '' : 'open');
  if (no) li.appendChild(el('span', 'no', String(no)));
  li.appendChild(el('span', 'nm', name || 'Still open'));
  if (value) li.appendChild(el('span', 'val', value));
  return li;
}

function renderLanterns() {
  const L = state.lanterns;
  const root = el('section', 'mode');
  root.id = 'lanterns';
  root.appendChild(el('h1', 'big', 'Light the Lanterns'));
  const cols = el('div', 'cols');

  const five = el('div', 'col');
  five.appendChild(el('h2', '', 'First five to light a row'));
  const ol = el('ol');
  L.five.forEach((c, i) => ol.appendChild(boardRow(i + 1, c && c.name, c && clock(c.rowAt))));
  five.appendChild(ol);

  const most = el('div', 'col');
  most.appendChild(el('h2', '', 'Most lanterns lit'));
  if (L.champion || L.closed || !L.most.length) {
    const box = el('div', 'hush');
    if (L.champion) {
      box.appendChild(el('p', 'nm', L.champion.name));
      box.appendChild(el('p', 'sub', L.champion.count + ' of ' + L.total + ' lanterns'));
    } else {
      box.appendChild(el('p', 'nm', L.closed ? 'The lanterns are in' : 'Who will light the most?'));
      box.appendChild(el('p', 'sub', L.closed ? 'We’ll reveal the winner soon.' : 'One more prize, after the first five.'));
    }
    most.appendChild(box);
  } else {
    const ul = el('ol');
    L.most.forEach((c) => ul.appendChild(boardRow(0, c.name, c.count + ' of ' + L.total)));
    most.appendChild(ul);
  }
  cols.append(five, most);
  root.appendChild(cols);

  const foot = el('div', 'foot');
  foot.appendChild(qrBox('qr'));
  const txt = el('div');
  txt.appendChild(el('p', 'vote', L.closed ? 'Thank you for playing!' : 'Get your card at tomyjeyan.com/photos'));
  txt.appendChild(el('p', 'count', L.closed ? 'Keep sending us your photos.' : 'Tap Light the Lanterns, then type your name.'));
  foot.appendChild(txt);
  root.appendChild(foot);
  return root;
}

function renderChampion() {
  const { champion, total } = state.lanterns;
  const root = el('section', 'mode');
  root.id = 'champion';
  root.appendChild(el('p', 'what', 'Most lanterns lit'));
  root.appendChild(el('h1', 'who', champion.name));
  root.appendChild(el('p', 'n', champion.count + ' of ' + total + ' lanterns'));
  return root;
}

/* A guest lit a row: their photos, each with what it should show, for the whole
   room to check. Whole photos, never cropped: the proof may be at the edge. */
function renderRowCheck() {
  const { place, name, photos } = state.lanterns.row;
  const root = el('section', 'mode');
  root.id = 'rowcheck';
  root.dataset.who = name + place;
  root.appendChild(el('div', 'bloom'));
  root.appendChild(el('p', 'what', 'A row is lit!'));
  root.appendChild(el('h1', 'who', name));
  const row = el('div', 'row');
  photos.forEach((p, i) => {
    const f = el('figure', 'shot');
    f.style.setProperty('--i', i);
    const pic = el('div', 'pic');
    const img = (cls) => { const n = el('img', cls); n.alt = ''; n.src = src(p.copy); return n; };
    if (p.ready) pic.append(img('back'), img('front')); else pic.appendChild(el('p', '', 'See the guest’s phone'));
    if (p.ready && p.kind === 'video') pic.appendChild(el('span', 'play'));
    f.append(pic, el('figcaption', '', p.label));
    row.appendChild(f);
  });
  root.appendChild(row);
  root.appendChild(el('p', 'askall', 'Do the photos match?'));
  return root;
}

function renderRowWinner() {
  const { place, name } = state.lanterns.row;
  const root = el('section', 'mode');
  root.id = 'rowwinner';
  root.appendChild(el('p', 'what', 'Winner number ' + place + ' of 5'));
  root.appendChild(el('h1', 'who', name));
  root.appendChild(el('p', 'n', 'One of the first five to light a row'));
  return root;
}

/* Shortlist and winner need a moment; without one the screen falls back to the wall. */
function modeOf(s) {
  if (s.lanterns && s.mode === 'lanterns') return 'lanterns';
  if (s.lanterns && s.mode === 'lanterns-winner' && s.lanterns.champion) return 'champion';
  if (s.lanterns && s.lanterns.row && s.mode === 'lanterns-check') return 'rowcheck';
  if (s.lanterns && s.lanterns.row && s.mode === 'lanterns-row') return 'rowwinner';
  return (s.mode === 'shortlist' || s.mode === 'winner') && s.moment ? s.mode : 'wall';
}

/* What must change for the stage to differ. Signed URLs are left out, so a
   fresh signature alone never redraws the screen. */
function keyOf(s, withVotes = true) {
  const m = s.moment;
  const mode = modeOf(s);
  if (mode === 'lanterns' || mode === 'champion') return mode + JSON.stringify(s.lanterns);
  if (mode === 'rowcheck') return ['r', s.lanterns.row.name, s.lanterns.row.place, s.lanterns.row.photos.map((x) => x.id + x.ready).join(',')].join('|');
  if (mode === 'rowwinner') return ['rw', s.lanterns.row.name, s.lanterns.row.place].join('|');
  if (mode === 'shortlist') return ['s', m.id, withVotes ? m.votes : '', m.shortlist.map((x) => x.id).join(',')].join('|');
  if (mode === 'winner') return ['w', m.id, m.winner ? m.winner.id : 'none'].join('|');
  return ['a', (s.wall || []).map((x) => x.id).join(',')].join('|');
}

function urlsOf(s) {
  const m = s.moment;
  const mode = modeOf(s);
  if (mode === 'rowcheck') return s.lanterns.row.photos.filter((x) => x.ready).map((x) => x.copy);
  if (mode === 'lanterns' || mode === 'champion' || mode === 'rowwinner') return [];
  if (mode === 'shortlist') return m.shortlist.map((x) => x.copy);
  if (mode === 'winner') return m.winner ? [m.winner.copy] : [];
  return (s.wall || []).slice(0, FEATURED + GRID).map((x) => x.copy);
}

/* New photos shift everyone down the list; keep pointing at the video that is playing. */
function holdVideo(s) {
  if (!playingId) return;
  const i = (s.wall || []).slice(0, FEATURED).findIndex((x) => x.id === playingId);
  if (i < 0) playingId = ''; else rotateIdx = i;
}

/* Swap the stage. Videos going off are emptied, or they'd keep downloading unseen. */
function putUp(node) {
  const old = [...stage.querySelectorAll('video')];
  stage.replaceChildren(node);
  old.forEach((v) => { v.pause(); v.removeAttribute('src'); v.load(); });
}

let drawing = 0;
let drawingKey = ''; // the key being preloaded right now, if any
async function draw() {
  const s = state;
  if (!s) return;
  const mode = modeOf(s);
  if (mode === 'wall') holdVideo(s);
  const key = keyOf(s) + (mode === 'wall' ? '#' + rotateIdx : '');
  if (key === shownKey) { drawing++; drawingKey = ''; return; } // what's up is already right: drop any older draw
  // The same photos are already loading. Starting again would cancel that load
  // every poll, and one slow photo would then keep the screen from ever changing.
  // The vote count and the wall's rotation don't change which photos load, so
  // they're left out here; the renderers read the latest state when it lands.
  const loadKey = keyOf(s, false);
  if (loadKey === drawingKey) return;
  const ticket = ++drawing;
  drawingKey = loadKey;
  await preload(urlsOf(s).map(src));
  if (ticket !== drawing) return;
  drawingKey = '';
  if (mode === 'wall') holdVideo(state);
  const holding = mode === 'wall' && playingId && stage.querySelector('#wall .feature video');
  const node = mode === 'lanterns' ? renderLanterns() : mode === 'champion' ? renderChampion() : mode === 'rowcheck' ? renderRowCheck() : mode === 'rowwinner' ? renderRowWinner() : mode === 'shortlist' ? renderShortlist() : mode === 'winner' ? renderWinner() : renderWall();
  // A changed name or count updates in place; only a new view fades in.
  if (stage.firstChild && stage.firstChild.id === node.id && node.id === 'lanterns') node.style.animation = 'none';
  // Same guest, one photo changed: no second flash.
  if (node.id === 'rowcheck' && stage.firstChild && stage.firstChild.id === node.id && stage.firstChild.dataset.who === node.dataset.who) node.classList.add('still');
  shownKey = key;
  if (holding) {
    // A new photo came in mid-video: change the small ones, leave the video playing.
    stage.querySelector('#wall .grid').replaceWith(node.querySelector('.grid'));
  } else {
    putUp(node);
    startRotation(mode);
  }
  tell('ready');
}

/* A photo stays 8 s. A video stays until it ends, or VIDEO_MAX_MS; one that hasn't
   started in 8 s (slow internet, a format this computer can't play) is passed over. */
function startRotation(mode) {
  clearTimeout(rotateTimer);
  playingId = '';
  if (mode !== 'wall') return;
  const v = stage.querySelector('.feature video');
  const next = () => {
    clearTimeout(rotateTimer);
    const n = Math.min(FEATURED, state && state.wall ? state.wall.length : 0);
    if (n < 2) { // nothing to move on to: play it again
      if (v) { v.currentTime = 0; v.play().catch(() => {}); }
      rotateTimer = setTimeout(next, v ? VIDEO_MAX_MS : ROTATE_MS);
      return;
    }
    playingId = '';
    rotateIdx = (rotateIdx + 1) % n;
    draw();
  };
  rotateTimer = setTimeout(next, ROTATE_MS);
  if (!v) return;
  playingId = v.dataset.id;
  v.addEventListener('playing', () => {
    clearTimeout(rotateTimer);
    rotateTimer = setTimeout(next, VIDEO_MAX_MS);
  }, { once: true });
  v.addEventListener('ended', () => { if (v.isConnected) next(); });
}

/* ---------- voting cues: take turns through the moments being voted on ---------- */
function withVoting(s) {
  if (!VOTE.length || !contest) return s;
  const mine = contest.moments.slice(VOTE[0] - 1, VOTE[1]);
  if (s.mode !== 'wall' && s.moment && mine.some((m) => m.id === s.moment.id)) return s;
  // The reveal and a row check beat a voting turn: someone just tapped for them.
  if (['lanterns-winner', 'lanterns-check', 'lanterns-row'].includes(s.mode)) return s;
  const open = mine.filter((m) => m.phase === 'voting' && (m.shortlist || []).length);
  if (!open.length && s.mode === 'lanterns') return s;
  if (!open.length) return { ...s, mode: 'wall', moment: null };
  const m = open[Math.floor(Date.now() / VOTE_MS) % open.length];
  return { ...s, mode: 'shortlist', moment: { id: m.id, title: m.title, shortlist: m.shortlist, votes: null } };
}
if (VOTE.length) setInterval(() => { if (feed) { state = withVoting(feed); draw(); } }, 1000);

let upAtFirst = null; // what the operator had on the screen when this view opened
function withForced(s) {
  if (!FORCE || ['lanterns-check', 'lanterns-row'].includes(s.mode)) return s;
  const up = s.mode + (s.moment ? s.moment.id : '');
  if (upAtFirst === null) upAtFirst = up;
  if (up !== upAtFirst || (FORCE === 'lanterns' && !s.lanterns)) return s;
  return { ...s, mode: FORCE, moment: null };
}

/* ---------- polling ---------- */
function showGate(msg) {
  clearTimeout(pollTimer);
  if (EMBED) { tell('password'); return; } // the show's control page asks for it
  $('gate').hidden = false;
  $('gateMsg').textContent = msg || '';
  $('pw').focus();
}

async function poll() {
  if (polling) return;
  polling = true;
  const [r, c] = await Promise.all([
    call(BASE, 'GET', FORCE === 'lanterns' ? '/screen?board=1' : '/screen', { password, timeout: 8000 }),
    VOTE.length ? call(BASE, 'GET', '/contest', { password, timeout: 8000 }) : null,
  ]);
  polling = false;
  if (c && c.ok && c.body && Array.isArray(c.body.moments)) contest = c.body;
  if (r.status === 403) {
    store.del();
    password = '';
    failures = 0;
    $('note').hidden = true;
    showGate('That password does not match.');
    return;
  }
  if (r.ok && r.body && r.body.mode) {
    failures = 0;
    $('note').hidden = true;
    feed = r.body;
    state = withForced(withVoting(feed));
    draw();
  } else if (++failures >= 3) {
    $('note').hidden = false;
  }
  pollTimer = setTimeout(poll, POLL_MS);
}

$('gateForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = norm($('pw').value);
  if (!v) return;
  password = v;
  store.set(v);
  $('pw').value = '';
  $('gate').hidden = true;
  $('gateMsg').textContent = '';
  poll();
});

/* ---------- full screen and wake lock ---------- */
let lock = null;
async function keepAwake() {
  try {
    if (navigator.wakeLock && !lock) {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
    }
  } catch (e) { lock = null; }
}
function syncFs() {
  $('fs').hidden = EMBED || !!document.fullscreenElement || !document.documentElement.requestFullscreen;
}
$('fs').addEventListener('click', async () => {
  try { await document.documentElement.requestFullscreen(); } catch (e) { /* refused */ }
  keepAwake();
});
document.addEventListener('fullscreenchange', syncFs);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });
syncFs();
keepAwake();

if (EMBED) {
  addEventListener('message', (e) => {
    const v = e.source === window.parent && e.data && norm(e.data.tjPhotosPassword);
    if (!v || (v === password && !polling && state)) return;
    if (v === password && polling) return;
    password = v;
    store.set(v);
    clearTimeout(pollTimer);
    poll();
  });
}
if (password) { tell('connecting'); poll(); } else showGate('');
