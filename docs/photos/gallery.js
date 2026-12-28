/* The gallery: the Light the Lanterns winners, the top five per moment, every
   photo and video the guests sent, and the full-screen viewer. All of it comes
   from the Worker's GET /gallery, a page at a time. */

import { call, mediaUrl } from './lib/api.js';
import { shownName, clockTime, thumbUrl, addNew, step } from './lib/gallery-ui.js';

const ICON_PLAY = '<svg class="play" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="rgba(5,4,3,.55)"/><path d="M9.8 7.8v8.4l6.6-4.2z" fill="#fff"/></svg>';
const STALE_MS = 5 * 3600 * 1000; // the photo links last at least 6 hours

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const describe = (it) => (it.kind === 'video' ? 'Video' : 'Photo') + ' by ' + shownName(it.guest) + (it.moment ? ', ' + it.moment : '');

/* env: {base, getPassword(), $(id), onTitles()} */
export function createGallery({ base, getPassword, $, onTitles }) {
  let items = [];       // every photo loaded so far, newest first
  let counts = { total: 0, photos: 0, videos: 0 };
  let kind = '';        // the filter: '', 'photo' or 'video'
  let loadedAt = 0;
  let run = 0;          // a newer load() makes an older one stop
  let titles = new Map();
  let viewing = null;   // {list, i, from: the button it was opened from}

  const src = (it) => mediaUrl(base, it.copy);
  const filtered = () => (kind ? items.filter((it) => it.kind === kind) : items);

  function tile(it, open, n) {
    const b = el('button', 'ph');
    b.type = 'button';
    b.setAttribute('aria-label', (n ? 'Number ' + n + '. ' : '') + describe(it));
    const img = new Image();
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = n === 1 ? src(it) : thumbUrl(src(it));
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

  function drawTop(top) {
    $('top').hidden = !top.length;
    $('go-top').hidden = !top.length;
    $('cats').replaceChildren(...top.map((m) => {
      const cat = el('section', 'cat');
      cat.appendChild(el('h3', '', m.title));
      const rest = el('div', 'rest');
      m.items.forEach((it, i) => {
        const box = i ? el('div') : cat;
        const b = tile(it, (from) => openViewer(m.items, i, from), i + 1);
        if (!i) b.classList.add('big');
        box.append(b, el('p', i ? 'by' : 'by one', shownName(it.guest)));
        if (i) rest.appendChild(box);
      });
      if (rest.childElementCount) cat.appendChild(rest);
      return cat;
    }));
  }

  const gridTile = (it) => tile(it, (from) => { const list = filtered(); openViewer(list, list.indexOf(it), from); });

  function drawGrid() {
    $('grid').replaceChildren(...filtered().map(gridTile));
  }

  function drawCounts() {
    $('n-all').textContent = counts.total;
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
        titles = new Map(r.body.top.map((m) => [m.id, m.title]));
        onTitles();
        drawLanterns(r.body.lanterns);
        drawTop(r.body.top);
        drawCounts();
        $('results').hidden = false;
        $('grid').replaceChildren();
        markChip();
      }
      const added = addNew(fresh, r.body.items);
      fresh = fresh.concat(added);
      items = fresh;
      $('grid').append(...added.filter((it) => !kind || it.kind === kind).map(gridTile));
      from = r.body.next;
    }
    note(items.length ? '' : 'No photos here yet.');
  }

  $('all-retry').addEventListener('click', load);
  // A page left open past the links' life gets new ones when it's looked at again.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && loadedAt && Date.now() - loadedAt > STALE_MS && !$('viewer').open) load();
  });

  const segs = [...document.querySelectorAll('.seg button')];
  segs.forEach((b) => b.addEventListener('click', () => {
    kind = b.dataset.kind;
    segs.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    drawGrid();
  }));

  /* ---------- the chips that follow the scroll ---------- */

  const chips = [['winners', 'go-winners'], ['top', 'go-top'], ['all', 'go-all']];
  function markChip() {
    const past = chips.filter(([s, c]) => !$(c).hidden && $(s).getBoundingClientRect().top < window.innerHeight * 0.35);
    const now = past.length ? past[past.length - 1][1] : (chips.find(([, c]) => !$(c).hidden) || [])[1];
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
    $('viewer-moment').textContent = it.moment || '';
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

  function openViewer(list, i, from) {
    viewing = { list, i, from };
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
    stopVideo();
    stage.replaceChildren();
    document.documentElement.classList.remove('viewing');
    if (viewing && viewing.from.isConnected) viewing.from.focus({ preventScroll: true });
    viewing = null;
  });
  $('viewer-close').addEventListener('click', () => viewer.close());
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

  return { load, titleOf: (id) => titles.get(id) || '' };
}
