/* The gallery: the guests' film and a few photos, the photos of each moment's vote (its winner once
   closed, the saved top five before one opens), the Light the Lanterns winners, everyone's cards
   (lantern-card.js), every photo and video the guests sent, and the
   full-screen viewer. The photos come from the Worker's GET /gallery, a page at a
   time; voting from GET /contest, asked again every minute the page is visible. */

import { call, mediaUrl } from './lib/api.js';
import { shownName, clockTime, thumbUrl, addNew, step, topBoard, inAlbum, handful } from './lib/gallery-ui.js?v=11';
import { createCards } from './lantern-card.js?v=11';
import { saveItem } from './save.js?v=11';

const ICON_PLAY = '<svg class="play" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="rgba(5,4,3,.55)"/><path d="M9.8 7.8v8.4l6.6-4.2z" fill="#fff"/></svg>';
const POLL_MS = 60000;
const ICON_TICK = '<span class="tick"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span>';
const STALE_MS = 5 * 3600 * 1000; // the photo links last at least 6 hours

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const describe = (it) => (it.kind === 'video' ? 'Video' : 'Photo') + ' by ' + shownName(it.guest) + (it.moment ? ', ' + it.moment : '');

const line = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
const ICON_PICTURE = line('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 4.5-4.5 3.5 3.5 2.5-2.5 5 4.5"/>');
const ICON_FILM = line('<rect x="3" y="6.5" width="12.5" height="11" rx="2"/><path d="m15.5 10.5 5-3v9l-5-3z"/>');

/* env: {base, device, getPassword(), $(id), onTitles(), onMoments(moments), onEntry(moment id)} */
export function createGallery({ base, device, getPassword, $, onTitles, onMoments, onEntry }) {
  let items = [];       // every photo loaded so far, newest first
  let counts = { total: 0, photos: 0, videos: 0 };
  let kind = '';        // the filter: '', 'photo' or 'video'
  let loadedAt = 0;
  let run = 0;          // a newer load() makes an older one stop
  let titles = new Map();
  let top = [];         // the saved top five per moment
  let moments = [];     // the contest's moments: phase, shortlist, my vote
  let drawn = '';       // what the Top 5 section shows now, so a poll redraws only a change
  let viewing = null;   // {list, i, from: the button it was opened from, vote: moment id or ''}
  const cards = createCards({ base, getPassword, $, el, playIcon: ICON_PLAY, openViewer: (...a) => openViewer(...a) });

  const src = (it) => mediaUrl(base, it.copy);
  const filtered = () => items.filter((it) => inAlbum(it, kind));

  function tile(it, open, n, big) {
    const b = el('button', 'ph');
    b.type = 'button';
    if (big) b.classList.add('big');
    b.setAttribute('aria-label', (n ? 'Number ' + n + '. ' : '') + describe(it));
    const img = new Image();
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = big ? src(it) : thumbUrl(src(it));
    b.appendChild(img);
    if (n) b.appendChild(el('b', 'num', n));
    if (it.kind === 'video') b.insertAdjacentHTML('beforeend', ICON_PLAY);
    b.addEventListener('click', () => open(b));
    return b;
  }

  /* ---------- the three sections ---------- */

  function drawLanterns(l) {
    $('winners').hidden = !l;
    $('go-winners').hidden = !l;
    if (!l) return;
    $('champ-name').textContent = l.most.name;
    $('champ-count').textContent = l.most.count + ' of ' + l.most.total + ' lanterns';
    $('five').replaceChildren(...l.five.map((c, i) => {
      const li = el('li');
      li.append(el('b', '', i + 1), el('span', '', c.name), el('em', '', clockTime(c.rowAt)));
      return li;
    }));
  }

  const youVoted = (m) => {
    const mine = m.items.find((it) => it.id === m.myVote);
    return mine ? [el('p', 'mine', 'You voted for ' + (mine === m.winner ? 'the winner' : shownName(mine.guest)))] : [];
  };

  // A moment whose voting closed with a winner: that one big, the others small and without numbers.
  function wonCat(cat, m, hd, othersOpen) {
    cat.classList.add('won');
    if (othersOpen) hd.appendChild(el('span', 'st', 'Closed'));
    const list = [m.winner, ...m.items.filter((it) => it !== m.winner)];
    const open = (i) => (from) => openViewer(list, i, from);
    const b = tile(m.winner, open(0), 0, true);
    b.dataset.id = m.winner.id;
    b.setAttribute('aria-label', 'Winner. ' + b.getAttribute('aria-label'));
    b.appendChild(el('span', 'rib', 'Winner'));
    const left = el('div'), right = el('div'), rest = el('div', 'rest');
    left.append(b, el('p', 'wname', shownName(m.winner.guest)), ...youVoted(m));
    list.slice(1).forEach((it, i) => {
      const t = tile(it, open(i + 1));
      t.dataset.id = it.id;
      const box = rest.appendChild(el('div'));
      box.append(t, el('p', 'by', shownName(it.guest)));
    });
    const both = cat.appendChild(el('div', 'won-in'));
    both.append(left);
    if (list.length > 1) { right.append(el('p', 'also', 'Also in the vote'), rest); both.append(right); }
    return cat;
  }

  function drawTop() {
    const board = topBoard(top, moments);
    const key = JSON.stringify(board.map((m) => [m.id, m.voting, m.ended, m.accepting, m.myVote, m.winner && m.winner.id, m.items.map((it) => it.id + it.copy)]));
    if (key === drawn) return;
    drawn = key;
    const voting = board.some((m) => m.voting);
    const ended = !voting && board.some((m) => m.ended);
    const won = ended && board.some((m) => m.winner);
    $('top').hidden = $('go-top').hidden = !board.length;
    $('go-top').textContent = voting ? 'Vote' : won ? 'Winners' : ended ? 'Moments' : 'Top 5';
    $('top-h').textContent = voting ? 'Vote for your favorites' : won ? 'Your favorite photos' : ended ? 'The photos you voted on' : 'Top 5 per moment';
    $('top-sub').textContent = voting ? 'All the photos up for voting. Tap one to see it bigger, then vote. One vote per moment.'
        + (board.some((m) => m.accepting) ? ' Have a better one? Send your entry.' : '')
      : won ? 'You voted, and these came out on top. Thank you to everyone who sent an entry.'
      : ended ? 'Voting has closed. Thank you for voting!' : 'The best-scored photos sent for each of the six moments.';
    $('top-tag').textContent = voting ? 'Voting is open' : ended ? 'Voting has closed' : 'The favorites';
    $('top-tag').classList.toggle('on', voting);
    $('cats').replaceChildren(...board.map((m) => {
      const cat = el('section', 'cat');
      const hd = cat.appendChild(el('div', 'hd'));
      hd.appendChild(el('h3', '', m.title));
      if (m.winner) return wonCat(cat, m, hd, voting);
      if (m.voting) hd.appendChild(el('span', m.myVote ? 'st ok' : 'st', m.myVote ? 'Voted' : 'Pick one'));
      else if (voting && m.ended) hd.appendChild(el('span', 'st', 'Closed'));
      // The photos of a vote are all the same size, so none looks like the favorite.
      const rest = el('div', m.voting || m.ended ? 'ballot' : 'rest');
      m.items.forEach((it, i) => {
        const big = !i && !m.voting && !m.ended;
        const box = big ? cat : el('div');
        const b = tile(it, (from) => openViewer(m.items, i, from, m.voting ? m.id : ''), it.n, big);
        b.dataset.id = it.id;
        if (m.myVote === it.id) {
          b.classList.add('picked');
          b.insertAdjacentHTML('beforeend', ICON_TICK);
          b.setAttribute('aria-label', b.getAttribute('aria-label') + ', your vote');
        }
        box.append(b, el('p', big ? 'by one' : 'by', shownName(it.guest)));
        if (!big) rest.appendChild(box);
      });
      if (rest.childElementCount) cat.appendChild(rest);
      const mine = m.items.find((it) => it.id === m.myVote);
      if (mine) cat.appendChild(el('p', 'mine', 'You voted for #' + mine.n));
      if (m.accepting) {
        const b = el('button', 'enter');
        b.type = 'button';
        b.innerHTML = ICON_PICTURE + ICON_FILM;
        b.append(el('span', '', 'Send your entry'), el('span', 'sr-only', ' for ' + m.title));
        b.addEventListener('click', () => onEntry(m.id));
        cat.appendChild(b);
      }
      return cat;
    }));
  }

  const gridTile = (it) => tile(it, (from) => { const list = filtered(); openViewer(list, list.indexOf(it), from); });

  function drawFew() {
    const six = handful(items, 6, Math.random);
    $('few-grid').replaceChildren(...six.map((it, i) => tile(it, (from) => openViewer(six, i, from))));
  }

  // The film loads only when it is tapped.
  $('film-play').addEventListener('click', () => {
    const v = el('video');
    v.controls = v.playsInline = v.autoplay = true;
    v.poster = 'film/poster.jpg';
    v.setAttribute('aria-label', 'Through Your Eyes');
    v.src = 'film/through-your-eyes.mp4';
    $('film').replaceChildren(v);
    v.focus({ preventScroll: true });
  });

  function drawGrid() {
    $('grid').replaceChildren(...filtered().map(gridTile));
  }

  function drawCounts() {
    $('n-all').textContent = counts.total;
    $('few-n').textContent = counts.total.toLocaleString('en-US');
    $('n-photo').textContent = counts.photos;
    $('n-video').textContent = counts.videos;
  }

  /* ---------- loading ---------- */

  function note(text, retry) {
    $('all-note').textContent = text;
    $('all-note').hidden = !text;
    $('all-retry').hidden = !retry;
  }

  async function load() {
    const mine = ++run;
    note('Loading the photos…');
    let from = 0;
    let fresh = [];
    while (from !== null) {
      const r = await call(base, 'GET', '/gallery?from=' + from, { password: getPassword(), timeout: 20000 });
      if (mine !== run) return;
      if (!r.ok) {
        note(items.length ? "Some photos didn't load." : "The photos didn't load. Check your signal and try again.", true);
        return;
      }
      if (from === 0) {
        loadedAt = Date.now();
        counts = r.body;
        r.body.top.forEach((m) => titles.set(m.id, m.title));
        onTitles();
        drawLanterns(r.body.lanterns);
        cards.drawBoard(r.body.cards || []);
        top = r.body.top;
        drawTop();
        drawCounts();
        $('results').hidden = false;
        $('grid').replaceChildren();
        // The six wait for the whole album, so any photo can be one of them.
        if (!$('few-grid').childElementCount) $('few-grid').replaceChildren(...Array.from({ length: 6 }, () => el('div', 'hold')));
        markChip();
      }
      const added = addNew(fresh, r.body.items);
      fresh = fresh.concat(added);
      items = fresh;
      $('grid').append(...added.filter((it) => inAlbum(it, kind)).map(gridTile));
      from = r.body.next;
    }
    $('n-booth').textContent = items.filter((it) => inAlbum(it, 'booth')).length || '';
    drawFew();
    note(items.length ? '' : 'No photos here yet.');
  }

  $('all-retry').addEventListener('click', load);

  /* ---------- voting ---------- */

  let pollTimer = 0;
  async function poll() {
    clearTimeout(pollTimer);
    if (document.hidden) return; // the visibilitychange below asks again
    const r = await call(base, 'GET', '/contest?device=' + encodeURIComponent(device), { password: getPassword(), timeout: 8000 });
    if (r.ok && Array.isArray(r.body.moments)) {
      moments = r.body.moments;
      moments.forEach((m) => titles.set(m.id, m.title));
      onMoments(moments);
      if (loadedAt) drawTop();
      if (viewing) syncVote();
    }
    clearTimeout(pollTimer);
    pollTimer = setTimeout(poll, POLL_MS);
  }

  const momentOf = (id) => moments.find((m) => m.id === id);

  function syncVote(error) {
    const m = viewing.vote && momentOf(viewing.vote);
    const it = viewing.list[viewing.i];
    const b = $('viewer-vote');
    const mine = !!m && m.myVote === it.id;
    b.hidden = !m || m.phase !== 'voting';
    b.disabled = mine;
    b.classList.toggle('done', mine);
    b.textContent = mine ? 'You voted for this one' : 'Vote for this one';
    $('vote-err').textContent = error || '';
  }

  async function cast() {
    const id = viewing.vote;
    const entry = viewing.list[viewing.i].id;
    $('viewer-vote').disabled = true;
    const r = await call(base, 'POST', '/vote', { password: getPassword(), json: { moment: id, entry, device }, timeout: 15000 });
    const m = momentOf(id);
    if (r.ok && m) { m.myVote = entry; drawTop(); }
    const code = r.body && r.body.error;
    if (viewing) {
      syncVote(r.ok ? '' : code === 'voting-closed' ? 'Voting just closed for this one.'
        : code === 'not-on-shortlist' ? 'That one was taken off the list. Pick another.'
          : "Couldn't send your vote. Check your signal and try again.");
    }
    if (code === 'voting-closed' || code === 'not-on-shortlist') {
      const keep = $('vote-err').textContent;
      await poll();
      if (viewing) $('vote-err').textContent = keep;
    }
  }
  $('viewer-vote').addEventListener('click', cast);
  // A page left open past the links' life gets new ones when it's looked at again.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && loadedAt) poll();
    if (!document.hidden && loadedAt && Date.now() - loadedAt > STALE_MS && !$('viewer').open && !$('lcard').open) load();
  });

  const segs = [...document.querySelectorAll('.seg button')];
  segs.forEach((b) => b.addEventListener('click', () => {
    kind = b.dataset.kind;
    segs.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    drawGrid();
  }));

  /* ---------- the chips that follow the scroll ---------- */

  const chips = [['top', 'go-top'], ['winners', 'go-winners'], ['cards', 'go-cards'], ['all', 'go-all']];
  function markChip() {
    const past = chips.filter(([s, c]) => !$(c).hidden && $(s).getBoundingClientRect().top < window.innerHeight * 0.35);
    const now = past.length ? past[past.length - 1][1] : ''; // none yet, up at the film
    chips.forEach(([, c]) => { if (c === now) $(c).setAttribute('aria-current', 'true'); else $(c).removeAttribute('aria-current'); });
  }
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; markChip(); });
  }, { passive: true });

  /* ---------- the full-screen viewer ---------- */

  const viewer = $('viewer');
  const stage = $('viewer-stage');

  function stopVideo() {
    const v = stage.querySelector('video');
    if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
  }

  function draw() {
    const it = viewing.list[viewing.i];
    stopVideo();
    $('viewer-n').textContent = (viewing.i + 1) + ' of ' + viewing.list.length;
    $('viewer-who').textContent = shownName(it.guest);
    $('viewer-moment').textContent = (it.moment || '') + (it.missed ? ' · Not counted' : '');
    $('viewer-ask').hidden = !it.ask;
    $('viewer-ask').lastElementChild.textContent = it.ask || '';
    $('save-msg').textContent = '';
    syncVote();
    $('viewer-prev').disabled = viewing.i === 0;
    $('viewer-next').disabled = viewing.i === viewing.list.length - 1;
    if (it.kind === 'video') {
      const v = el('video');
      v.controls = v.playsInline = v.autoplay = true;
      v.poster = src(it);
      v.setAttribute('aria-label', describe(it));
      v.addEventListener('error', () => {
        if (!v.getAttribute('src')) return; // we took it down ourselves
        const img = new Image();
        img.src = src(it);
        img.alt = describe(it);
        stage.replaceChildren(img, el('p', 'v-err', "This video can't play on this phone. Try another browser."));
      });
      v.src = mediaUrl(base, it.orig);
      stage.replaceChildren(v);
    } else {
      const img = new Image();
      img.alt = describe(it);
      img.src = src(it);
      stage.replaceChildren(img);
      const next = viewing.list[viewing.i + 1];
      if (next) new Image().src = src(next); // ready before the next tap
    }
  }

  function openViewer(list, i, from, vote = '') {
    viewing = { list, i, from, vote };
    const film = $('film').querySelector('video');
    if (film) film.pause();
    draw();
    viewer.showModal();
    document.documentElement.classList.add('viewing');
    $('viewer-close').focus();
  }

  function move(d) {
    const i = step(viewing.i, d, viewing.list.length);
    if (i === viewing.i) return;
    viewing.i = i;
    draw();
  }

  // Runs however it was closed: the button, Esc or the phone's back gesture.
  viewer.addEventListener('close', () => {
    if (viewer.open) return; // the event comes late: another photo is already open
    stopVideo();
    stage.replaceChildren();
    document.documentElement.classList.toggle('viewing', $('lcard').open);
    // A vote redraws the section, so the photo it was opened from may be a new button.
    const id = viewing && viewing.from.dataset.id;
    const back = !viewing ? null : viewing.from.isConnected ? viewing.from : [...$('cats').querySelectorAll('.ph')].find((b) => b.dataset.id === id);
    if (back) back.focus({ preventScroll: true });
    viewing = null;
  });
  $('viewer-close').addEventListener('click', () => viewer.close());
  $('viewer-save').addEventListener('click', async () => {
    const it = viewing.list[viewing.i], b = $('viewer-save');
    b.disabled = true;
    const say = await saveItem(it.kind, it.kind === 'video' ? mediaUrl(base, it.orig) : src(it));
    b.disabled = false;
    if (viewing && viewing.list[viewing.i] === it) $('save-msg').textContent = say; // still on that one
  });
  $('viewer-prev').addEventListener('click', () => move(-1));
  $('viewer-next').addEventListener('click', () => move(1));
  viewer.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'VIDEO') return; // arrows seek in a video
    if (e.key === 'ArrowLeft') move(-1);
    if (e.key === 'ArrowRight') move(1);
  });
  let touch = null;
  stage.addEventListener('touchstart', (e) => {
    touch = e.touches.length === 1 && e.target.tagName !== 'VIDEO' ? [e.touches[0].clientX, e.touches[0].clientY] : null;
  }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    // Zoomed in, a swipe looks around the photo instead.
    if (!touch || (window.visualViewport && window.visualViewport.scale > 1.05)) return;
    const dx = e.changedTouches[0].clientX - touch[0], dy = e.changedTouches[0].clientY - touch[1];
    if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) move(dx < 0 ? 1 : -1);
    touch = null;
  }, { passive: true });

  return { load: () => { load(); poll(); }, titleOf: (id) => titles.get(id) || '' };
}
