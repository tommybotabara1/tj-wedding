// tomyjeyan.com/album: the wedding album. Data: album.json (tools/album_export.py). Media: <html data-media>.
(() => {
'use strict';
const LOCAL = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);  // laptop test: media from the export folder on :8812
const MEDIA = LOCAL ? `http://${location.hostname}:8812` : document.documentElement.dataset.media.replace(/\/$/, '');
const $ = id => document.getElementById(id);
const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props || {}); (kids || []).forEach(k => n.append(k)); return n; };
const here = i => i >= 990000 && i < 1000000;  // supplier crops, kept next to this page (tools/album_suppliers.py CROP)
const root = i => here(i) ? '.' : MEDIA;
const big = i => `${root(i)}/p/${i}.jpg`, thumb = i => `${root(i)}/t/${i}.jpg`;
const nf = n => n.toLocaleString('en-US');
const clock = t => new Date(t * 1000).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' });
const startLabel = s => { const [h, m] = s.split(':').map(Number); return h === 0 ? 'Morning' : `${(h % 12) || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

// Looks. The studio's looks: [name, tint, brightness, contrast, saturate, glow, soft-light tint].
// Photographer and Photographer soft: ['name', 'pro', strength], made from each photo's own settings (album.json k, tools/album_export.py).
const STUDIO = [
  ['Warm', '#ffbf7f', 1.045, 1.025, .97, 0, .17],
  ['Champagne glow', '#f2ca92', 1.085, .965, .94, .095, .16],
  ['Blush romance', '#f4a2b5', 1.07, .97, .91, .085, .19],
  ['Soft sage', '#c1d4af', 1.075, .98, .80, .06, .16],
  ['Silver mist', '#ffffff', 1.04, 1.045, 0, .085, .05],
  ['Honey film', '#e8ac64', 1.035, 1.075, .89, .075, .23],
  ['Pearl light', '#e5edf8', 1.115, .94, .84, .115, .11]];
const half = l => [l[0], l[1], 1 + (l[2] - 1) / 2, 1 + (l[3] - 1) / 2, 1 + (l[4] - 1) / 2, l[5] / 2, l[6] / 2, true];
const LOOKS = [['Original'], ...STUDIO, ['Photographer', 'pro', 1], ['Photographer soft', 'pro', .5], half(['Photographer film', '#c1d4af', 1, .875, .9, 0, .062])];

// The photographers' edit, fitted on their 258 edited photos: white balance, faces lifted to where they put them,
// a little depth back in the darks, slightly richer colour and rosier mid-tones.
function photographerLook(ctx, w, h, k, strength) {
  if (!k) return;  // a photographer's edit already
  const [gam, gr, gg, gb, lo] = k, bp = lo * .35, gains = [gr, gg, gb];
  const lut = [0, 1, 2].map(c => { const t = new Float32Array(256); for (let v = 0; v < 256; v++) { const x = Math.pow(Math.min(1, v / 255 * gains[c]), gam); t[v] = Math.max(0, (x - bp) / (1 - bp)); } return t; });
  const img = ctx.getImageData(0, 0, w, h), d = img.data, s = strength;
  for (let p = 0; p < d.length; p += 4) {
    let r = lut[0][d[p]], g = lut[1][d[p + 1]], b = lut[2][d[p + 2]];
    const L = .2126 * r + .7152 * g + .0722 * b, rose = Math.sin(Math.min(1, L) * Math.PI);
    r = L + (r - L) * 1.12 + .010 * rose; g = L + (g - L) * 1.12 - .002 * rose; b = L + (b - L) * 1.12 - .004 * rose;
    d[p] += (r * 255 - d[p]) * s; d[p + 1] += (g * 255 - d[p + 1]) * s; d[p + 2] += (b * 255 - d[p + 2]) * s;
  }
  ctx.putImageData(img, 0, 0);
}

function applyLook(ctx, w, h, look, id) {
  if (!look || look.length < 3) return;
  if (look[1] === 'pro') { const p = byId.get(id); return photographerLook(ctx, w, h, p && p.k, look[2]); }
  const [, tint, b, c, s, glow, soft] = look;
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) { const x = Math.min(255, v * b); lut[v] = x * c + 127.5 * (1 - c); }
  const a = .213, g = .715, k = .072;
  const m = [a + (1 - a) * s, g - g * s, k - k * s, a - a * s, g + (1 - g) * s, k - k * s, a - a * s, g - g * s, k + (1 - k) * s];
  for (let p = 0; p < d.length; p += 4) {
    const r = lut[d[p]], gg = lut[d[p + 1]], bb = lut[d[p + 2]];
    d[p] = m[0] * r + m[1] * gg + m[2] * bb; d[p + 1] = m[3] * r + m[4] * gg + m[5] * bb; d[p + 2] = m[6] * r + m[7] * gg + m[8] * bb;
  }
  ctx.putImageData(img, 0, 0);
  ctx.save();
  if (soft) { ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = soft; ctx.fillStyle = tint; ctx.fillRect(0, 0, w, h); }
  if (glow) {
    ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = glow;
    ctx.setTransform(w, 0, 0, h, 0, 0);
    const gr = ctx.createRadialGradient(.5, .4, 0, .5, .4, .78);
    gr.addColorStop(0, '#fff'); gr.addColorStop(.35, tint); gr.addColorStop(.75, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, 1, 1);
  }
  ctx.restore();
}
const loadImg = src => new Promise((ok, bad) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => bad(new Error('Could not load the photo')); i.src = src; });
async function rendered(id, look, max) {
  const im = await loadImg(big(id));
  const sc = max ? Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)) : 1;
  const cv = el('canvas', { width: Math.round(im.naturalWidth * sc), height: Math.round(im.naturalHeight * sc) });
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(im, 0, 0, cv.width, cv.height); applyLook(ctx, cv.width, cv.height, look, id);
  return cv;
}
const toBlob = cv => new Promise(ok => cv.toBlob(ok, 'image/jpeg', .92));
// Photo booth clips: 4 seconds, no sound, about 1 MB. Fetched whole, because iPhones won't play a video from a server that can't send parts of it.
async function clipBlob(id) { const r = await fetch(`${MEDIA}/v/${id}.mp4`); if (!r.ok) throw new Error('Could not load the clip'); return new Blob([await r.arrayBuffer()], { type: 'video/mp4' }); }
const isClip = id => { const p = byId.get(id); return !!(p && p.v); };
const fileName = (id, look) => isClip(id) ? `Tommy-and-Jeyan-${id}.mp4` : `Tommy-and-Jeyan-${id}${look && look.length > 2 ? '-' + look[0].replace(/\s+/g, '-') : ''}.jpg`;
async function photoBlob(id, look) {
  const clip = byId.get(id); if (clip && clip.v) return clipBlob(id);
  if (!look || look.length < 3) { const r = await fetch(big(id)); if (!r.ok) throw new Error('Could not load the photo'); return r.blob(); }
  return toBlob(await rendered(id, look));
}
// Saving. Guests (many of them older) should get photos straight into their phone's gallery, never a zip:
//  iPhone/iPad: the share menu's "Save Image(s)" puts them in Photos. Safari only opens it right after a tap, so
//               photos are made first, then one tap per set of SET_IOS opens it.
//  Android: each photo downloads on its own; Downloads shows up in Gallery and Google Photos.
//  Computers: one photo downloads as is; many come as one zip.
const TOUCH = matchMedia('(pointer:coarse)').matches;
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const SHARE_FILES = (() => { try { return !!(navigator.canShare && navigator.canShare({ files: [new File([new Blob(['x'], { type: 'image/jpeg' })], 'x.jpg', { type: 'image/jpeg' })] })); } catch (e) { return false; } })();
const TO_PHOTOS = IOS && SHARE_FILES, PHONE = TOUCH || IOS;
const SET_IOS = 20;
function download(blob, name) {
  const url = URL.createObjectURL(blob), a = el('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const wait = ms => new Promise(ok => setTimeout(ok, ms));

// Zip (stored, no compression: JPEGs don't shrink) for Download all.
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(files) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data), n = f.data.length;
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(8, 0, true);
    h.setUint32(14, crc, true); h.setUint32(18, n, true); h.setUint32(22, n, true); h.setUint16(26, name.length, true);
    parts.push(h.buffer, name, f.data);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true);
    c.setUint32(16, crc, true); c.setUint32(20, n, true); c.setUint32(24, n, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    cen.push(c.buffer, name); off += 30 + name.length + n;
  }
  const size = cen.reduce((s, x) => s + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cen, e.buffer], { type: 'application/zip' });
}

// State
let A, byId = new Map(), part = '', kind = 'all', list = [], drawn = 0, sections = new Map();
let person = null, vlist = [], vi = 0;
let SUP = [];  // Our suppliers (suppliers.json, tools/album_suppliers.py)
// Photos by our friend Francis (album.json c='francis', tools/album_add_sets.py). They are in their part of the day and together here.
const FR = { n: 'Francis Valencia', r: 'Our Official Unofficial Photographer', a: [], by: true };
const photosN = n => `${nf(n)} ${n === 1 ? 'photo' : 'photos'}`;
const hashOf = g => g.by ? '#francis' : g.fav ? '#fav' : g.sup ? '#s=' + g.sup : '#g=' + encodeURIComponent(g.n);

// Favourites: kept on this device only (no sign-in).
const FKEY = 'tj-album-favourites';
let favs = new Set(); try { favs = new Set(JSON.parse(localStorage.getItem(FKEY) || '[]')); } catch (e) {}
const saveFavs = () => { try { localStorage.setItem(FKEY, JSON.stringify([...favs])); } catch (e) {} };
const favList = () => [...favs].map(i => byId.get(i)).filter(Boolean).sort((a, b) => a.t - b.t);
let toastTimer = 0;
function toast(t) { const n = $('toast'); n.textContent = t; n.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { n.hidden = true; }, 1800); }
function favChip() {
  let b = $('parts').querySelector('[data-k="fav"]'); const n = favList().length;
  if (!n) { if (b) b.remove(); return; }
  if (!b) { b = el('button', { type: 'button', className: 'favchip' }); b.dataset.k = 'fav'; $('parts').prepend(b); }
  b.textContent = `♥ My favourites · ${nf(n)}`; b.setAttribute('aria-pressed', String(!!(person && person.fav)));
}
function showFavs() { showPerson({ n: 'My favourites', a: favList().map(p => p.i), fav: true }); }

function tile(p, i, arr) {
  const b = el('button', { type: 'button', className: 'tile' }); b.dataset.i = p.i;
  b.setAttribute('aria-label', p.s ? `Photo ${i + 1}` : `${p.v ? 'Video' : 'Photo'} at ${clock(p.t)}`);
  const im = el('img', { alt: '', loading: 'lazy', decoding: 'async', width: 160, height: 160 });
  im.onload = () => im.classList.add('in'); im.src = p.v ? `${MEDIA}/v/${p.i}.jpg` : thumb(p.i);
  b.append(im);
  if (favs.has(p.i)) b.append(el('span', { className: 'fav', textContent: '♥', ariaHidden: 'true' }));
  if (p.v) b.append(el('span', { className: 'play' }, [el('span', { textContent: '▶' })]), el('span', { className: 'len', textContent: p.len || '' }));
  b.onclick = () => openViewer(arr, i);
  return b;
}

function chips() {
  const counts = {}; for (const p of A.photos) counts[p.p] = (counts[p.p] || 0) + 1;
  const mk = (k, label, n) => { const b = el('button', { type: 'button' }); b.dataset.k = k; b.append(label); if (n) b.append(el('small', { textContent: nf(n) })); b.setAttribute('aria-pressed', String(k === part)); return b; };
  $('parts').replaceChildren(mk('', 'Whole day', A.photos.length + A.videos.length), ...(SUP.length ? [mk('sup', 'Our suppliers', SUP.length)] : []), ...(FR.a.length ? [mk('francis', 'Photos by Francis', FR.a.length)] : []), ...A.parts.filter(x => counts[x.k]).map(x => mk(x.k, x.n, 0)));
  $('parts').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.k === 'fav') return showFavs(); if (b.dataset.k === 'francis') return showPerson(FR); part = b.dataset.k; build(); scrollTo({ top: $('browse').offsetTop - 8, behavior: 'smooth' }); };
  favChip();
  if (A.videos.some(v => v.p !== 'booth')) {
    $('kinds').hidden = false;
    const k = (v, t) => { const b = el('button', { type: 'button', textContent: t }); b.dataset.v = v; b.setAttribute('aria-pressed', String(v === kind)); return b; };
    $('kinds').replaceChildren(k('all', `All · ${nf(A.photos.length + A.videos.length)}`), k('photo', 'Photos'), k('video', 'Videos'));
    $('kinds').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; kind = b.dataset.v; build(); };
  }
}

// Our suppliers: a card for each, then their own page of photos (album/#s=<name>) they can be sent.
function supplierCards() {
  list = []; drawn = 0; sections = new Map(); $('status').textContent = '';
  const cards = SUP.map(s => {
    const im = el('img', { alt: '', loading: 'lazy', decoding: 'async' }); im.onload = () => im.classList.add('in'); im.src = thumb(s.c);
    const b = el('button', { type: 'button', className: 'scard' }, [el('span', { className: 'pic' }, [im]), el('span', { className: 'sn', textContent: s.n }), el('span', { className: 'srole', textContent: s.r }), el('span', { className: 'sc', textContent: photosN(s.a.length) })]);
    b.onclick = () => showSupplier(s); return b;
  });
  $('sections').replaceChildren(el('section', { className: 'sec' }, [el('h2', {}, ['Our suppliers', el('small', { textContent: 'The people who made our day' })]), el('div', { className: 'scards' }, cards)]));
}
function showSupplier(s, quiet) { showPerson({ n: s.n, a: s.a, sup: s.k, s }, quiet); }
function build() {
  $('parts').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === part)));
  favChip();
  $('kinds').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === kind)));
  if (part === 'sup') return supplierCards();
  const all = [...(kind === 'video' ? [] : A.photos), ...(kind === 'photo' ? [] : A.videos)].filter(p => !part || p.p === part).sort((a, b) => (a.p === 'booth') - (b.p === 'booth') || a.t - b.t);
  list = all; drawn = 0; sections = new Map();
  $('sections').replaceChildren();
  $('status').textContent = all.length ? '' : 'Nothing here yet.';
  draw();
}
function draw() {
  const end = Math.min(list.length, drawn + 90);
  for (; drawn < end; drawn++) {
    const p = list[drawn];
    let s = sections.get(p.p);
    if (!s) {
      const info = A.parts.find(x => x.k === p.p) || { n: 'More from the day', s: '' };
      const all = list.filter(x => x.p === p.p), c = all.filter(x => x.v).length, n = all.length - c;
      const g = el('div', { className: 'grid' });
      const h = el('h2', {}, [info.n, el('small', { textContent: `${info.s ? startLabel(info.s) + ' · ' : ''}${photosN(n)}${c ? ` and ${nf(c)} short ${c === 1 ? 'clip' : 'clips'}` : ''}` })]);
      $('sections').append(el('section', { className: 'sec' }, [h, g]));
      s = g; sections.set(p.p, g);
    }
    s.append(tile(p, drawn, list));
  }
}
new IntersectionObserver(es => { if (es.some(e => e.isIntersecting) && list && drawn < list.length) draw(); }, { rootMargin: '1200px 0px' }).observe($('more'));

// Find your photos
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function search() {
  const q = $('q').value.trim(); $('qx').hidden = !q;
  if (!q) { $('matches').replaceChildren(); $('qinfo').textContent = ''; return; }
  const nq = norm(q);
  const found = A.guests.filter(g => norm(g.n).includes(nq)).sort((a, b) => norm(a.n).indexOf(nq) - norm(b.n).indexOf(nq) || b.a.length - a.a.length).slice(0, 12);
  const by = FR.a.length && norm(`${FR.n} ${FR.r}`).includes(nq);
  const sup = SUP.filter(s => norm(s.n + ' ' + s.r).includes(nq)).slice(0, 4);
  $('qinfo').textContent = !found.length && (sup.length || by) ? '' : found.length ? `${found.length === 12 ? 'Top 12' : found.length} ${found.length === 1 ? 'guest matches' : 'guests match'} “${q}”` : `No guest named “${q}” yet. Try your first or last name.`;
  $('matches').replaceChildren(...found.map(g => {
    const at = norm(g.n).indexOf(nq), nm = el('span', { className: 'nm' });
    nm.append(g.n.slice(0, at), el('mark', { textContent: g.n.slice(at, at + q.length) }), g.n.slice(at + q.length), el('span', { className: 'ct', textContent: `${nf(g.a.length)} ${g.a.length === 1 ? 'photo' : 'photos'}` }));
    const b = el('button', { type: 'button' }, [el('span', { className: 'ini', textContent: g.n.trim()[0].toUpperCase() }), nm, el('span', { className: 'go', textContent: 'See photos ›' })]);
    b.onclick = () => showPerson(g);
    return el('li', {}, [b]);
  }), ...(by ? [FR] : []).map(g => {
    const b = el('button', { type: 'button' }, [el('span', { className: 'ini', textContent: '📷', ariaHidden: 'true' }), el('span', { className: 'nm' }, ['Photos by Francis', el('span', { className: 'ct', textContent: `${g.r} · ${photosN(g.a.length)}` })]), el('span', { className: 'go', textContent: 'See photos ›' })]);
    b.onclick = () => showPerson(g); return el('li', {}, [b]);
  }), ...sup.map(s => {
    const b = el('button', { type: 'button' }, [el('span', { className: 'ini', textContent: s.n[0] }), el('span', { className: 'nm' }, [s.n, el('span', { className: 'ct', textContent: `${s.r} · ${photosN(s.a.length)}` })]), el('span', { className: 'go', textContent: 'See photos ›' })]);
    b.onclick = () => showSupplier(s);
    return el('li', {}, [b]);
  }));
}
function showPerson(g, quiet) {
  person = g;
  $('matches').replaceChildren(); $('qinfo').textContent = '';
  $('browse').hidden = true; $('person').hidden = false;
  $('pback').textContent = g.sup ? 'All suppliers' : 'Whole album';
  $('pname').textContent = g.n; $('pcount').textContent = g.by ? `${g.r} · ${photosN(g.a.length)}` : g.sup ? `${g.s.r} · ${photosN(g.a.length)}` : g.fav ? `${nf(g.a.length)} ${g.a.length === 1 ? 'photo' : 'photos'} · saved on this device` : `${nf(g.a.length)} ${g.a.length === 1 ? 'photo' : 'photos'} of you`;
  const arr = g.a.map(i => byId.get(i)).filter(Boolean);
  const grid = $('pgrid'); grid.replaceChildren(); let n = 0;
  grid.className = g.sup ? '' : 'grid';
  if (g.sup) for (const x of g.s.g) {
    if (x.n) grid.append(el('h3', { className: 'sgroup' }, [x.n, el('small', { textContent: photosN(x.a.length) })]));
    grid.append(el('div', { className: 'grid' }, x.a.map(i => tile(byId.get(i), arr.indexOf(byId.get(i)), arr)))); n = arr.length;
  }
  const more = () => { const end = Math.min(arr.length, n + 90); for (; n < end; n++) grid.append(tile(arr[n], n, arr)); };
  more(); grid.onscroll = null; window.onscroll = () => { if (!$('person').hidden && n < arr.length && innerHeight + scrollY > document.body.offsetHeight - 1500) more(); };
  const box = $('pdl'); box.replaceChildren();
  const SIZE = 150, chunks = Math.ceil(arr.length / SIZE);
  for (let c = 0; c < chunks; c++) {
    const from = c * SIZE, to = Math.min(arr.length, from + SIZE);
    const b = el('button', { type: 'button', className: c ? 'ghost' : 'primary', textContent: chunks === 1 ? (arr.length === 1 ? 'Download it with a look' : `Download all ${nf(arr.length)}${g.sup || g.by ? ' photos' : ' with a look'}`) : `Download ${nf(from + 1)}–${nf(to)}` });
    b.onclick = () => openSheet({ ids: arr.slice(from, to).map(p => p.i), label: g.n, part: chunks > 1 ? c + 1 : 0 });
    box.append(b);
  }
  if (g.sup) {
    const b = el('button', { type: 'button', className: 'ghost', textContent: '↗ Share this page' });
    b.onclick = async () => {
      const url = `${location.origin}${location.pathname}#s=${g.sup}`;
      if (navigator.share) { try { await navigator.share({ title: `${g.n} at Tommy & Jeyan's wedding`, url }); } catch (e) {} return; }
      try { await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; setTimeout(() => { b.textContent = '↗ Share this page'; }, 1800); } catch (e) {}
    };
    box.append(b);
  }
  if (chunks > 1) box.append(el('p', { textContent: `In sets of ${SIZE}, so each download stays a manageable size. You pick a look for each set.` }));
  if (!arr.length) box.append(el('p', { textContent: 'Tap ♥ on any photo to keep it here.' }));
  if (!quiet) { history.replaceState(null, '', hashOf(g)); scrollTo({ top: $('person').offsetTop - 10, behavior: 'smooth' }); }
}
function hidePerson() {
  const sup = person && person.sup; person = null; $('person').hidden = true; $('browse').hidden = false; $('q').value = ''; search();
  history.replaceState(null, '', location.pathname + (sup ? '#suppliers' : ''));
  if (sup) { part = 'sup'; build(); scrollTo({ top: $('browse').offsetTop - 8 }); } else if (part !== 'sup') build();
}
$('q').addEventListener('input', search);
$('qx').onclick = () => { $('q').value = ''; search(); $('q').focus(); };
$('pback').onclick = hidePerson;

// Viewer
const V = $('viewer');
function openViewer(arr, i) { vlist = arr; vi = i; if (!V.open) V.showModal(); show(); }
function show() {
  const p = vlist[vi], info = A.parts.find(x => x.k === p.p);
  $('vpart').textContent = p.s ? (person && person.sup ? person.n : 'Our suppliers') : `${info ? info.n : 'Our day'} · ${clock(p.t)}`;
  $('vby').textContent = p.c === 'francis' ? `Photo by ${FR.n}` : '';
  $('vpos').textContent = `${nf(vi + 1)} of ${nf(vlist.length)}`;
  zreset();
  // This photo and its two neighbours, side by side. A picture that is already on the stage is kept, so nothing flashes.
  if (clip && clip.p !== p) clipOff();
  const had = new Map([...ST.querySelectorAll('.slide')].map(n => [n.p, n]));
  slides = [-1, 0, 1].map(d => { const q = vlist[vi + d]; if (!q) return null; const n = had.get(q) || slide(q); had.delete(q); return n; });
  had.forEach(n => n.remove()); VI = slides[1];
  slides.forEach((n, k) => { if (!n) return; if (!n.isConnected) ST.prepend(n); n.alt = k !== 1 ? '' : p.v ? 'Photo booth clip' : p.s ? 'Photo from the wedding' : `Photo at ${clock(p.t)}`; n.ariaHidden = String(k !== 1); fit(n); });
  if (p.v && !clip) clipOn(p);
  place(0, false);
  const f = $('vfav'), on = favs.has(p.i); f.setAttribute('aria-pressed', String(on)); f.setAttribute('aria-label', on ? 'Remove from favourites' : 'Add to favourites'); f.textContent = on ? '♥' : '♡';
  V.querySelector('.prev').hidden = vi === 0; V.querySelector('.next').hidden = vi === vlist.length - 1;
  history.replaceState(null, '', '#p=' + p.i);
}
let clip = null, slides = [], VI = null, sx = 0;  // sx: how far the row of photos is pulled sideways
const GAP = 20, CALM = matchMedia('(prefers-reduced-motion:reduce)');
function slide(p) {
  const n = el('img', { className: 'slide', draggable: false }); n.p = p;
  if (p.v) { n.src = `${MEDIA}/v/${p.i}.jpg`; return n; }
  n.src = thumb(p.i); const full = new Image(); full.onload = () => { n.src = full.src; }; full.src = big(p.i);
  return n;
}
function fit(n) {
  const w = n.p.v ? 1280 : n.p.w, h = n.p.v ? 720 : n.p.h; if (!w || !h) return;
  const k = Math.min(1, ST.clientWidth / w, ST.clientHeight / h); n.style.width = `${Math.round(w * k)}px`; n.style.height = `${Math.round(h * k)}px`;
}
function place(x, anim) {
  sx = x; const W = ST.clientWidth + GAP;
  slides.concat(clip).forEach((n, k) => { if (!n) return; n.style.transition = anim && !CALM.matches ? 'transform .32s cubic-bezier(.2,.8,.25,1)' : 'none'; n.style.transform = `translateX(${x + (k < 3 ? k - 1 : 0) * W}px)`; });
}
function clipOff() { if (!clip) return; clip.pause(); if (clip.src) URL.revokeObjectURL(clip.src); clip.remove(); clip = null; }
async function clipOn(p) {
  const v = clip = el('video', { className: 'vclip', muted: true, loop: true, autoplay: true, playsInline: true }); v.p = p; fit(v);
  v.addEventListener('playing', () => v.classList.add('on'));  // its still picture shows until it moves
  v.setAttribute('playsinline', ''); v.setAttribute('aria-label', 'Photo booth clip'); VI.after(v);
  try { const b = await clipBlob(p.i); if (clip === v) { v.src = URL.createObjectURL(b); v.play().catch(() => {}); } }
  catch (e) { if (clip === v) toast('This clip could not load. Check your connection.'); }
}
// The next photo slides in from where the finger left it. On computers the buttons and arrow keys change it at once.
function step(d, glide = TOUCH) {
  const j = vi + d; if (j < 0 || j >= vlist.length) return;
  const W = ST.clientWidth + GAP, from = zs === 1 ? sx : 0; vi = j; show();
  if (!glide) return;
  place(Math.max(-1.6 * W, Math.min(1.6 * W, from + d * W)), false); VI.getBoundingClientRect(); place(0, true);
}
V.addEventListener('click', ev => {
  const g = ev.target.closest('[data-go]'); if (g) step(+g.dataset.go);
  if (ev.target.closest('[data-close]')) V.close();
  if (ev.target.closest('[data-sheet-close]')) closeSheet();
});
V.addEventListener('close', () => {
  closeSheet(); clipOff(); history.replaceState(null, '', person ? hashOf(person) : location.pathname + (part === 'sup' ? '#suppliers' : part === 'booth' ? '#booth' : ''));
  if (person && person.fav) showFavs();
});
$('vfav').onclick = () => {
  const id = vlist[vi].i;
  if (favs.has(id)) { favs.delete(id); toast('Removed from your favourites'); } else { favs.add(id); toast(`♥ Saved to your favourites · ${nf(favs.size)}`); }
  saveFavs(); show(); favChip();
  document.querySelectorAll(`.tile[data-i="${id}"]`).forEach(t => { const f = t.querySelector('.fav'); if (favs.has(id) && !f) t.append(el('span', { className: 'fav', textContent: '♥', ariaHidden: 'true' })); if (!favs.has(id) && f) f.remove(); });
};
V.addEventListener('keydown', ev => { if (!$('sheet').hidden) { if (ev.key === 'Escape') { ev.preventDefault(); closeSheet(); } return; } if (ev.key === 'ArrowLeft') step(-1); if (ev.key === 'ArrowRight') step(1); });
// Zoom: pinch or double-tap on phones, double-click or wheel on computers; drag to look around; swipe changes photo only when not zoomed.
const ST = $('stage'), pts = new Map();
let zs = 1, tx = 0, ty = 0, g0 = null, lastTap = { t: 0, x: 0, y: 0 };
const rel = e => { const r = ST.getBoundingClientRect(); return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }; };
function zapply(anim) {
  if (!VI) return;
  if (clip) zs = 1;  // clips don't zoom, a swipe still changes them
  zs = Math.min(5, Math.max(1, zs));
  const mx = Math.max(0, (VI.offsetWidth * zs - ST.clientWidth) / 2), my = Math.max(0, (VI.offsetHeight * zs - ST.clientHeight) / 2);
  tx = Math.min(mx, Math.max(-mx, tx)); ty = Math.min(my, Math.max(-my, ty));
  if (zs === 1) { tx = 0; ty = 0; place(0, anim); V.classList.remove('zoomed'); return; }
  VI.style.transition = anim ? 'transform .25s ease' : 'none';
  VI.style.transform = `translate(${tx}px,${ty}px) scale(${zs})`;
  V.classList.toggle('zoomed', zs > 1);
}
function zoomAt(s, m, anim) { const p = { x: (m.x - tx) / zs, y: (m.y - ty) / zs }; zs = Math.min(5, Math.max(1, s)); tx = m.x - p.x * zs; ty = m.y - p.y * zs; zapply(anim); }
function zreset() { zs = 1; tx = 0; ty = 0; pts.clear(); g0 = null; zapply(false); }
function gstart() {
  const a = [...pts.values()];
  if (a.length >= 2) { const m = { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 }; g0 = { pinch: true, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, m, s: zs, tx, ty, moved: true }; }
  else if (a.length === 1) g0 = { pinch: false, x: a[0].x, y: a[0].y, tx, ty, moved: false, axis: '', from: sx, trail: [[Date.now(), a[0].x]] };
  else g0 = null;
}
ST.addEventListener('pointerdown', e => {
  if (e.target.closest('button')) return;
  if (zs === 1 && VI && !pts.size) { const at = new DOMMatrix(getComputedStyle(VI).transform).m41; if (Math.abs(at) > 1) place(at, false); }  // catch a photo that is still gliding
  try { ST.setPointerCapture(e.pointerId); } catch (x) {} pts.set(e.pointerId, rel(e)); gstart();
});
ST.addEventListener('pointermove', e => {
  if (!pts.has(e.pointerId) || !g0) return;
  pts.set(e.pointerId, rel(e)); const a = [...pts.values()];
  if (g0.pinch && a.length >= 2) {
    const d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), m = { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 };
    const s = Math.min(5, Math.max(1, g0.s * d / g0.d)), p = { x: (g0.m.x - g0.tx) / g0.s, y: (g0.m.y - g0.ty) / g0.s };
    zs = s; tx = m.x - p.x * s; ty = m.y - p.y * s; zapply(false);
  } else if (!g0.pinch) {
    const dx = a[0].x - g0.x, dy = a[0].y - g0.y;
    if (Math.hypot(dx, dy) > 8) g0.moved = true;
    if (zs > 1) { tx = g0.tx + dx; ty = g0.ty + dy; zapply(false); return; }
    if (!g0.axis && g0.moved) g0.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (g0.axis !== 'x') return;
    const now = Date.now(); g0.trail.push([now, a[0].x]); while (g0.trail.length > 2 && now - g0.trail[0][0] > 90) g0.trail.shift();
    const x = g0.from + dx; place(vlist[vi + (x < 0 ? 1 : -1)] ? x : x * .3, false);  // the first and last photo only give a little
  }
});
function pend(e) {
  if (!pts.has(e.pointerId)) return;
  const p = rel(e), g = g0; pts.delete(e.pointerId);
  if (g && !g.pinch && pts.size === 0) {
    const dx = p.x - g.x, dy = p.y - g.y;
    if (!g.moved) {
      const now = Date.now();
      if (now - lastTap.t < 320 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 40) { lastTap.t = 0; if (zs > 1) { zs = 1; zapply(true); } else zoomAt(2.5, p, true); }
      else { lastTap = { t: now, x: p.x, y: p.y }; if (clip && clip.paused) clip.play().catch(() => {}); if (zs === 1 && sx) place(0, true); }
    } else if (zs === 1) {
      // A quick flick or a pull past a third of the screen changes the photo; anything less springs back.
      const [t, x0] = g.trail[0], v = (p.x - x0) / Math.max(16, Date.now() - t), flick = Math.abs(v) > .3 && v * dx > 0;
      const d = e.type !== 'pointerup' || g.axis !== 'x' ? 0 : flick ? (v < 0 ? 1 : -1) : Math.abs(sx) > ST.clientWidth / 3 ? (sx < 0 ? 1 : -1) : 0;
      if (d && vlist[vi + d]) step(d, true); else place(0, true);
    }
  }
  if (pts.size) { gstart(); if (g0) g0.moved = true; } else g0 = null;
}
ST.addEventListener('pointerup', pend);
ST.addEventListener('pointercancel', pend);
ST.addEventListener('wheel', e => { e.preventDefault(); zoomAt(zs * Math.exp(-e.deltaY * 0.0015), rel(e), false); }, { passive: false });
addEventListener('resize', () => { if (V.open) { slides.concat(clip).forEach(n => n && fit(n)); zapply(false); } });
$('vshare').onclick = async () => {
  // album.tomyjeyan.com/s/<id> gives chat apps this photo as the link preview, then opens the album at it (workers/album).
  const url = LOCAL || here(vlist[vi].i) || vlist[vi].v ? `${location.origin}${location.pathname}#p=${vlist[vi].i}` : `${MEDIA}/s/${vlist[vi].i}`;
  if (navigator.share) { try { await navigator.share({ title: "A photo from Tommy & Jeyan's wedding", url }); } catch (e) {} return; }
  try { await navigator.clipboard.writeText(url); $('vshare').textContent = 'Link copied'; setTimeout(() => { $('vshare').textContent = '↗ Share'; }, 1800); } catch (e) {}
};
$('vdl').onclick = () => openSheet({ ids: [vlist[vi].i] });  // a clip has no looks to pick: the sheet shows its picture and one button

// Download sheet with looks
let job = null, chosen = 0, base = null;
async function openSheet(j) {
  job = j; chosen = 0;
  if (!V.open) { vlist = j.ids.map(i => byId.get(i)); vi = 0; show(); V.showModal(); }
  const many = j.ids.length > 1;
  const pic = j.ids.find(i => !isClip(i)), clips = pic === undefined;
  $('stitle').textContent = many ? `Download ${photosN(j.ids.length)}` : clips ? 'Download this clip' : 'Download this photo';
  $('spreview').hidden = V.querySelector('.kicker').hidden = $('looks').hidden = clips;
  $('snote').textContent = clips && !many ? (TO_PHOTOS ? 'It goes straight to your Photos. Your phone will ask: tap “Save Video”.' : PHONE ? 'It saves to your phone and shows up in your Gallery or Google Photos.' : 'A 4-second video.') : saveNote(j.ids.length);
  $('sheet').hidden = false; $('sgo').disabled = false; label();
  const box = $('looks'); box.replaceChildren();
  base = null; if (clips) return;
  try { base = await rendered(pic, null, 900); } catch (e) { $('snote').textContent = 'This photo could not load. Check your connection and try again.'; return; }
  const small = el('canvas'); const sc = 160 / Math.max(base.width, base.height); small.width = Math.round(base.width * sc); small.height = Math.round(base.height * sc);
  small.getContext('2d').drawImage(base, 0, 0, small.width, small.height);
  LOOKS.forEach((l, n) => {
    if (l[1] === 'pro' && j.ids.every(i => !byId.get(i).k)) return;  // supplier, booth and Francis's photos are edited already
    const cv = el('canvas', { width: small.width, height: small.height }), ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(small, 0, 0); applyLook(ctx, cv.width, cv.height, l, pic);
    const wrap = el('div', {}, [cv]); if (l[7]) wrap.append(el('span', { className: 'tag', textContent: 'SUBTLE' }));
    const b = el('button', { type: 'button', className: 'look', role: 'radio' }, [wrap, el('span', { textContent: !n && byId.get(j.ids[0]).s ? 'As shown' : l[0] })]);
    b.dataset.n = n; b.setAttribute('aria-checked', String(n === chosen)); b.onclick = () => pick(n); box.append(b);
  });
  preview();
}
function pick(n) { if (ready) { ready = null; $('sgo').classList.remove('ready'); $('sgo').disabled = false; } chosen = n; $('looks').querySelectorAll('.look').forEach(b => b.setAttribute('aria-checked', String(+b.dataset.n === n))); label(); preview(); }
function label() { $('sgo').textContent = job && job.ids.every(isClip) ? 'Download the clip' : chosen ? `Download with ${LOOKS[chosen][0]}` : (job && job.ids.every(i => byId.get(i).s) ? (job.ids.length > 1 ? 'Download all as shown' : 'Download as shown') : job && job.ids.length > 1 ? 'Download originals' : 'Download original'); }
function preview() {
  if (!base) return; const cv = $('spreview'); cv.width = base.width; cv.height = base.height;
  const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.drawImage(base, 0, 0); applyLook(ctx, cv.width, cv.height, LOOKS[chosen], job && job.ids.find(i => !isClip(i)));
}
function closeSheet() { const was = !$('sheet').hidden; $('sheet').hidden = true; if (was && V.open) $('vdl').focus({ preventScroll: true });  // so the arrow keys keep working
  job = null; ready = null; $('sgo').classList.remove('ready'); }
function saveNote(n) {
  if (TO_PHOTOS) return n > 1 ? `They go straight to your Photos. Your phone will ask: tap “Save ${n > SET_IOS ? SET_IOS + ' Images' : n + ' Images'}”${n > SET_IOS ? `, then do it again for the next ${SET_IOS}` : ''}.` : 'It goes straight to your Photos. Your phone will ask: tap “Save Image”.';
  if (PHONE) return n > 1 ? 'They save to your phone one by one and show up in your Gallery or Google Photos. If your phone asks to allow several downloads, tap Allow.' : 'It saves to your phone and shows up in your Gallery or Google Photos.';
  return n > 1 ? 'One zip file. The look you pick goes on every photo. A big set takes a minute.' : 'Your download is the full-size photo.';
}
let ready = null;  // iPhone: photos made and waiting for the tap that opens Save to Photos
function done(b) { ready = null; b.textContent = 'Saved ✓'; b.disabled = false; setTimeout(() => { if (!ready) label(); }, 2500); }
async function shareReady(b) {
  const { files, rest, look, total } = ready;
  try { await navigator.share({ files }); }
  catch (e) { if (e.name === 'AbortError') { b.textContent = `Save ${files.length === 1 ? 'to Photos' : files.length + ' to Photos'}`; return; } throw e; }
  if (!rest.length) return done(b);
  await prepareIOS(b, rest, look, total);
}
async function prepareIOS(b, ids, look, total) {
  const set = ids.slice(0, SET_IOS), from = total - ids.length;
  const files = [];
  for (let n = 0; n < set.length; n++) {
    b.textContent = total > 1 ? `Getting photo ${from + n + 1} of ${total}…` : 'Getting your photo…';
    files.push(new File([await photoBlob(set[n], look)], fileName(set[n], look), { type: isClip(set[n]) ? 'video/mp4' : 'image/jpeg' }));
  }
  ready = { files, rest: ids.slice(SET_IOS), look, total };
  b.disabled = false;
  b.textContent = total > 1 ? `Save photos ${from + 1}–${from + set.length} to Photos` : 'Save to Photos';
  b.classList.add('ready');
}
$('sgo').onclick = async () => {
  const b = $('sgo');
  if (ready) { b.classList.remove('ready'); b.disabled = true; try { await shareReady(b); } catch (e) { ready = null; b.textContent = 'Something went wrong. Tap to try again.'; b.disabled = false; } return; }
  if (!job) return; const look = LOOKS[chosen], ids = job.ids; b.disabled = true;
  try {
    if (TO_PHOTOS) return await prepareIOS(b, ids, look, ids.length);
    if (PHONE || ids.length === 1) {
      for (let n = 0; n < ids.length; n++) {
        b.textContent = ids.length > 1 ? `Saving ${n + 1} of ${ids.length}…` : 'Saving…';
        download(await photoBlob(ids[n], look), fileName(ids[n], look));
        if (ids.length > 1) await wait(700);  // a short gap so the phone keeps every download
      }
    } else {
      const files = [];
      for (let n = 0; n < ids.length; n++) { b.textContent = `Preparing ${n + 1} of ${ids.length}…`; files.push({ name: fileName(ids[n], look), data: new Uint8Array(await (await photoBlob(ids[n], look)).arrayBuffer()) }); }
      const who = (job.label || 'Album').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-');
      download(zip(files), `Tommy-and-Jeyan-${who}${job.part ? '-' + job.part : ''}.zip`);
    }
    done(b);
  } catch (e) { ready = null; b.textContent = 'Something went wrong. Tap to try again.'; b.disabled = false; }
};

// Start
// Back to top
addEventListener('scroll', () => $('totop').classList.toggle('on', scrollY > innerHeight * 1.5), { passive: true });
$('totop').onclick = () => { $('title').focus({ preventScroll: true }); scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };

const suppliers = fetch('suppliers.json?v=7').then(r => r.ok ? r.json() : { suppliers: [] }).catch(() => ({ suppliers: [] }));
fetch('album.json?v=3').then(r => { if (!r.ok) throw new Error(); return r.json(); }).then(async data => {
  A = data; SUP = (await suppliers).suppliers; A.videos = A.videos || [];
  for (const p of A.photos) byId.set(p.i, p);
  FR.a = A.photos.filter(p => p.c === 'francis').map(p => p.i);
  for (const v of A.videos) { v.v = true; byId.set(v.i, v); }
  for (const s of SUP) { s.a = [...new Set(s.g.flatMap(x => x.a))]; s.a.forEach(i => { if (!byId.has(i)) byId.set(i, { i, s: true, t: 1e10 + i }); }); }
  chips(); build();
  const h = decodeURIComponent(location.hash.slice(1));
  if (h === 'fav') showFavs();
  else if (h === 'find') $('q').focus();
  else if (h.startsWith('g=')) { const g = A.guests.find(x => x.n === h.slice(2)); if (g) showPerson(g); }
  else if (h.startsWith('p=')) { const i = +h.slice(2), at = list.findIndex(p => p.i === i); if (at >= 0) openViewer(list, at); else if (byId.has(i)) openViewer([byId.get(i)], 0); }
  else if (h === 'suppliers') { part = 'sup'; build(); }
  else if (h === 'booth') { part = 'booth'; build(); scrollTo({ top: $('browse').offsetTop - 8 }); }
  else if (h === 'francis') showPerson(FR);
  else if (h.startsWith('s=')) { const s = SUP.find(x => x.k === h.slice(2)); if (s) showSupplier(s); }
}).catch(() => { $('status').textContent = 'The album could not open. Check your connection and refresh.'; });
})();
