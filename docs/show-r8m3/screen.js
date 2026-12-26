/* LED wall screen. Driven by the control page (index.html) or, on its own,
 * by the keyboard / a presentation clicker (arrows, PageUp/PageDown, space). */
(function () {
  const S = window.TJShow, CUES = S.CUES;
  const qs = new URLSearchParams(location.search);
  const PREVIEW = qs.has('preview');
  const stage = document.getElementById('stage');
  const layer = document.getElementById('layer');
  const black = document.getElementById('black');
  const gate = document.getElementById('gate');
  const opener = (() => { try { return window.opener && !window.opener.closed ? window.opener : null; } catch (e) { return null; } })();
  const parentWin = PREVIEW && window.parent !== window ? window.parent : null;

  // ---- scale the 1920x1080 stage to the window ---------------------------
  function fit() { const s = Math.min(innerWidth / 1920, innerHeight / 1080); stage.style.setProperty('--s', s); }
  addEventListener('resize', fit); fit();

  // ---- lantern sky -------------------------------------------------------
  // Three depths of paper sky lanterns, drawn like the invitation's lanterns
  // (amber paper, ribs, dark crown and base, flame). Far ones are tiny glows,
  // near ones are big and slow. "energy" sets how many fly and how fast;
  // release() sends a wave up from the bottom (entrance, reveal, party).
  const cv = document.getElementById('sky'), cx = cv.getContext('2d');
  let energy = 0.5, targetEnergy = 0.5;
  const SPR = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    let r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    r.addColorStop(0, 'rgba(255,214,140,.55)'); r.addColorStop(0.28, 'rgba(255,151,38,.26)'); r.addColorStop(1, 'rgba(188,74,18,0)');
    g.fillStyle = r; g.fillRect(0, 0, 256, 256);
    const body = new Path2D();             // slightly fuller at the bottom, like the invitation lantern
    body.moveTo(109, 96); body.bezierCurveTo(118, 92, 138, 92, 147, 96);
    body.bezierCurveTo(153, 112, 154, 136, 150, 152); body.bezierCurveTo(138, 158, 118, 158, 106, 152);
    body.bezierCurveTo(102, 136, 103, 112, 109, 96); body.closePath();
    r = g.createRadialGradient(128, 138, 2, 128, 134, 34);
    r.addColorStop(0, '#fff1a8'); r.addColorStop(0.5, '#ffb84f'); r.addColorStop(1, '#c85f18');
    g.fillStyle = r; g.fill(body);
    g.save(); g.clip(body); g.strokeStyle = 'rgba(98,38,12,.18)'; g.lineWidth = 1.2;
    for (let y = 108; y < 152; y += 11) { g.beginPath(); g.moveTo(100, y); g.lineTo(156, y); g.stroke(); }
    g.restore();
    g.fillStyle = '#6d331a'; g.fillRect(119, 92, 18, 4); g.fillRect(114, 153, 28, 4);
    r = g.createRadialGradient(128, 163, 0, 128, 163, 9);
    r.addColorStop(0, '#fff8d8'); r.addColorStop(0.45, '#ffc955'); r.addColorStop(1, 'rgba(255,151,38,0)');
    g.fillStyle = r; g.beginPath(); g.arc(128, 163, 9, 0, 6.283); g.fill();
    return c;
  })();
  const K = PREVIEW ? 0.45 : 1;
  const LAYERS = [ // count, size (sprite px), speed, alpha
    { n: Math.round(95 * K), d: [22, 52], v: [0.08, 0.2], a: [0.3, 0.6] },
    { n: Math.round(42 * K), d: [70, 130], v: [0.22, 0.42], a: [0.55, 0.85] },
    { n: Math.round(9 * K), d: [180, 300], v: [0.4, 0.62], a: [0.7, 0.95] },
  ];
  const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
  function spawn(l, L, fresh) {
    l.d = rnd(L.d[0], L.d[1]); l.x = Math.random() * 1920;
    l.y = fresh ? Math.random() * 1180 : 1080 + l.d * 0.5 + Math.random() * 260;
    l.v = rnd(L.v[0], L.v[1]); l.a = rnd(L.a[0], L.a[1]);
    l.sw = Math.random() * 6.28; l.sa = 6 + Math.random() * 16; l.ph = Math.random() * 6.28; l.f = 0.002 + Math.random() * 0.003;
    return l;
  }
  LAYERS.forEach(L => { L.items = []; for (let i = 0; i < L.n; i++) L.items.push(spawn({}, L, true)); });
  function release(n) { // a wave of mid and near lanterns rising from the bottom
    for (let i = 0; i < n; i++) {
      const L = i % 5 === 0 ? LAYERS[2] : LAYERS[1];
      const l = L.items[Math.floor(Math.random() * L.items.length)];
      spawn(l, L, false); l.y = 1100 + Math.random() * 700;
    }
  }
  let last = performance.now();
  function draw(t) {
    const dt = Math.min(48, t - last); last = t;
    energy += (targetEnergy - energy) * 0.02;
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, 1920, 1080);
    LAYERS.forEach((L, li) => {
      const count = Math.round(L.n * (li === 2 ? Math.max(0.25, energy) : 0.45 + energy * 0.55));
      for (let i = 0; i < count; i++) {
        const l = L.items[i];
        l.y -= l.v * dt * 0.06 * (0.6 + energy); l.sw += dt * 0.0005;
        if (l.y < -l.d * 0.6) spawn(l, L, false);
        const x = l.x + Math.sin(l.sw) * l.sa;
        const fade = Math.min(1, (1080 + l.d * 0.5 - l.y) / 260) * Math.min(1, (l.y + l.d * 0.5) / 240);
        const flick = 0.86 + 0.14 * Math.sin(t * l.f + l.ph);
        cx.globalAlpha = Math.max(0, Math.min(1, l.a * fade * flick * (0.6 + energy * 0.5)));
        const r = Math.cos(l.sw) * 0.06, co = Math.cos(r), si = Math.sin(r);
        cx.setTransform(co, si, -si, co, x, l.y);           // one call instead of save/translate/rotate/restore
        cx.drawImage(SPR, -l.d / 2, -l.d / 2, l.d, l.d);
      }
    });
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1;
    requestAnimationFrame(draw);
  }
  if (qs.has('still')) { last -= 16; draw(performance.now()); } else requestAnimationFrame(draw);

  // ---- helpers -------------------------------------------------------------
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function amp(text) { // render "&" in gold italic
    const f = document.createDocumentFragment();
    String(text).split('&').forEach((part, i) => { if (i) f.appendChild(el('span', 'amp', '&')); f.appendChild(document.createTextNode(part)); });
    return f;
  }
  function titleEl(text) {
    const h = el('h1', 'title'); h.appendChild(amp(text));
    if (text.length > 26) h.classList.add('long');
    if (text.length > 34) h.classList.add('xlong');
    return h;
  }
  function logo() { const d = el('div'); d.innerHTML = window.TJLogo ? window.TJLogo() : ''; return d.firstChild || d; }
  function tags() { const d = el('div', 'tags'); d.appendChild(el('span', '', '#SoaringWithTJ')); d.appendChild(el('span', '', '#ToMyJeyan')); return d; }
  function mono(variant) {
    const s = el('div', 'slide mono' + (variant === 'entrance' ? ' entrance' : ''));
    s.appendChild(logo());
    const n = el('h1', 'names script'); n.appendChild(amp('Tommy & Jeyan')); s.appendChild(n);
    if (variant === 'entrance') s.appendChild(el('div', 'rule'));
    else s.appendChild(tags());
    return s;
  }
  const ALBUM = Array.from({ length: 86 }, (_, i) => '../images/album/album-' + String(i + 1).padStart(2, '0') + '.webp');
  function kenBurns(container, every) {
    const kb = el('div', 'kb'); container.appendChild(kb);
    const order = ALBUM.slice().sort(() => Math.random() - 0.5);
    let k = 0, cur = null;
    function step() {
      if (!kb.isConnected) return;
      const img = new Image(); img.src = order[k++ % order.length];
      img.onload = () => { kb.appendChild(img); if (document.body.classList.contains('still')) img.classList.add('on'); else requestAnimationFrame(() => img.classList.add('on')); if (cur) { const old = cur; setTimeout(() => old.remove(), 2400); old.classList.remove('on'); } cur = img; };
      img.onerror = () => setTimeout(step, 50);
      setTimeout(step, every);
    }
    setTimeout(step, 30); // the slide is attached to the page right after build()
  }

  // ---- video files loaded from the control page ----------------------------
  const fileURL = {};
  let videoVolume = 1, videoMuted = false;
  let video = null; videoCue = null, statusTimer = null;
  function reportVideo() {
    if (PREVIEW) return;
    const v = video;
    send({ type: 'vstatus', id: videoCue, t: v ? v.currentTime : 0, d: v && isFinite(v.duration) ? v.duration : 0, paused: v ? v.paused : true, ended: v ? v.ended : false, err: v ? !!v.dataset.err : false });
  }

  // ---- boarding pass (16B bouquet & paper airplane toss) ---------------------
  // Laid out like a real airline pass: carrier band, route codes, field strip,
  // tear-off stub with the "barcode" (the Snap & Share QR, same file as the QR slides).
  const PLANE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>';
  // Static TJ monogram (letters, dove, leaf, heart trail, plane) taken from logo.js's markup.
  let markN = 0, markD = null;
  function tjMark(cls, flat) {
    if (!markD) {
      markD = {}; const t = el('div'); t.innerHTML = window.TJLogo ? window.TJLogo() : '';
      ['swoosh', 'tj', 'dove', 'w1', 'w2', 'leaf', 'trail', 'plane'].forEach(k => { const p = t.querySelector('.logo-anim path.lg-' + k); markD[k] = p ? p.getAttribute('d') : ''; });
    }
    const id = 'tjm' + (++markN), P = k => '<path fill-rule="evenodd" d="' + markD[k] + '"' ;
    const gold = flat ? '' : ' fill="url(#' + id + ')"';
    return '<svg class="' + cls + '" viewBox="0 0 60 54.5" aria-hidden="true">' +
      (flat ? '' : '<defs><linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="18" y2="56"><stop offset="0" stop-color="#f6e2b4"/><stop offset=".45" stop-color="#e0b97e"/><stop offset="1" stop-color="#b98549"/></linearGradient></defs>') +
      '<g' + gold + '>' + ['swoosh', 'tj', 'dove', 'w1', 'w2', 'plane'].map(k => P(k) + '/>').join('') +
      P('leaf') + (flat ? '' : ' fill="#b4b98a"') + '/>' + P('trail') + (flat ? '' : ' fill="#eab3a0"') + '/></g></svg>';
  }
  function boardingPass(c) {
    const b = Object.assign({ flight: 'TJ 143', from: 'MNL', fromCity: 'Manila', to: 'FOREVER', toCity: 'Happily ever after',
      date: '27 DEC 2026', passenger: 'Lucky Catcher', gate: 'Dance Floor', boarding: 'Now', seat: 'Yours', cls: 'First',
      zone: '1', terminal: 'Gallio Events Hall', departs: 'Right after the catch', baggage: 'Love only', pnr: 'TJ1227', etkt: '143 1227 2026', seq: '001', url: 'tomyjeyan.com/photos' }, c.pass || {});
    const f = (k, v, cls) => '<div class="f' + (cls ? ' ' + cls : '') + '"><span class="k">' + k + '</span><span class="v">' + v + '</span></div>';
    const w = el('div', 'pass-wrap');
    w.innerHTML =
      '<div class="pass">' +
        '<div class="main">' +
          '<div class="band"><div class="carrier">' + tjMark('mark') + '<span class="air">TJ Air<small>Tommy &amp; Jeyan Airways</small></span></div>' +
            '<div class="doc">Boarding pass<span class="cls">' + b.cls + ' class</span></div></div>' +
          '<div class="body">' +
            tjMark('wm', true) +
            '<div class="top"><div><span class="k">Now boarding · Zone ' + b.zone + '</span><div class="big">' + (c.title || 'Next to Board') + '</div></div>' +
              '<div class="meta">' + f('Flight', b.flight) + f('Date', b.date) + '</div></div>' +
            '<div class="route"><div class="pt"><div class="code">' + b.from + '</div><div class="city">' + b.fromCity + '</div></div>' +
              '<div class="path"><span class="line"></span><span class="pl">' + PLANE + '</span><span class="line"></span><div class="via">' + b.flight + ' · Non-stop</div></div>' +
              '<div class="pt to"><div class="code">' + b.to + '</div><div class="city">' + b.toCity + '</div></div></div>' +
            '<div class="strip info">' + f('Terminal', b.terminal) + f('Departs', b.departs) + f('Baggage', b.baggage) + f('Booking ref', b.pnr) + f('Seq', b.seq) + '</div>' +
            '<div class="strip">' + f('Passenger', b.passenger) + f('Gate', b.gate) + f('Boarding', b.boarding, 'hot') + f('Seat', b.seat) + f('Class', b.cls) + '</div>' +
            '<div class="fine">ETKT ' + b.etkt + ' · Gate closes when the music stops · Non-transferable, except by catch</div>' +
          '</div>' +
        '</div>' +
        '<div class="stub">' +
          '<div class="band"><span class="air">TJ Air</span><span class="doc">Boarding pass</span></div>' +
          '<div class="sbody">' +
            '<div class="srow">' + f('Flight', b.flight) + f('Seat', b.seat) + '</div>' +
            '<div class="sroute">' + b.from + '<span class="pl">' + PLANE + '</span>' + b.to + '</div>' +
            '<div class="qr"><img src="../photos/screen/qr.svg" alt="QR code for ' + b.url + '"></div>' +
            '<div class="scan">Scan to snap &amp; share<b>' + b.url + '</b></div>' +
            '<div class="sfoot">Zone ' + b.zone + ' · Seq ' + b.seq + ' · ' + b.pnr + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    return w;
  }

  // ---- the live photo game (photo wall, voting, winners) ------------------------
  // The real tomyjeyan.com/photos/screen page runs inside the show, also from the offline copy,
  // so nobody switches windows. It stays invisible until its first photos are up. With no
  // internet the wall shows where to go instead, and the page is tried again every 15 s.
  let photoPw = '';
  const PHOTOS = location.protocol === 'file:' ? 'https://tomyjeyan.com/photos/screen/' : '../photos/screen/';
  function photoGame(s, c) {
    const w = el('div', 'wall-off'); w.appendChild(el('p', 'kicker', c.show === 'lanterns' ? 'Light the Lanterns' : c.vote ? 'Vote for your favourite' : 'Share your photos'));
    w.appendChild(titleEl('tomyjeyan.com/photos')); s.appendChild(w);
    const f = el('iframe'); f.allow = 'autoplay; screen-wake-lock'; f.title = 'Live photo game'; f.tabIndex = -1;
    const url = PHOTOS + (c.vote ? '?vote=' + c.vote : c.show ? '?show=' + c.show : '');
    f.src = url; s.appendChild(f);
    let status = 'loading';
    const report = () => send({ type: 'photos', status, preview: PREVIEW });
    const late = setTimeout(() => w.classList.add('on'), 6000);
    const onMsg = (e) => {
      if (e.source !== f.contentWindow || !e.data || !e.data.tjPhotos) return;
      status = e.data.tjPhotos;
      if (status === 'ready') { clearTimeout(late); f.classList.add('on'); w.classList.remove('on'); }
      if (status === 'password') s._sendPw();
      report();
    };
    let tried = ''; // each password goes over once, so a wrong one can't loop
    s._sendPw = () => { if (photoPw && photoPw !== tried && status !== 'ready' && status !== 'loading') { tried = photoPw; f.contentWindow.postMessage({ tjPhotosPassword: photoPw }, '*'); } };
    addEventListener('message', onMsg);
    const retry = setInterval(() => {
      if (!s.isConnected) { clearInterval(retry); clearTimeout(late); removeEventListener('message', onMsg); return; }
      if (status === 'loading') { f.src = url; report(); }
    }, 15000);
    report();
  }

  // ---- slide builders ---------------------------------------------------------
  function build(c, step) {
    let s;
    switch (c.kind) {
      case 'standby':
        targetEnergy = c.variant === 'entrance' ? 1 : 0.6;
        if (c.variant === 'entrance') release(PREVIEW ? 10 : 28);
        return mono(c.variant);
      case 'title': {
        s = el('div', 'slide ' + (c.variant || ''));
        targetEnergy = c.variant === 'party' || c.variant === 'surprise' ? 1 : 0.6;
        if (c.variant === 'party' || c.variant === 'surprise') release(PREVIEW ? 10 : 30);
        if (c.variant === 'final') s.appendChild(logo());
        if (c.variant === 'boarding') { s.appendChild(boardingPass(c)); return s; }
        if (c.kicker) s.appendChild(el('p', 'kicker', c.kicker));
        s.appendChild(titleEl(c.title));
        if (c.sub) s.appendChild(el('p', 'sub' + (c.variant === 'final' ? ' script' : ''), c.sub));
        if (c.variant === 'final') { s.appendChild(tags()); return s; }
        if (c.variant === 'credits') {
          const g = el('div', 'credit-grid');
          [['Venue', 'Gallio Events Hall'], ['Church', 'St. Therese Parish'], ['Host', 'JV Cruz'],
           ['Coordination', 'Alore Event Management'], ['Catering', 'Casa Ibarra'], ['Styling, lights & sound', 'Tropical Blooms Florist'],
           ['Photo, video & same-day edit', 'ALCEEO'], ['Hair & makeup', 'Hershey Gonzales'], ['DJ', 'Albert Cifra'],
           ['Photobooth & coffee', 'The Memory Station & The Brewery Station']].forEach(([a, b]) => { const d = el('div'); d.appendChild(el('small', '', a)); d.appendChild(document.createTextNode(b)); g.appendChild(d); });
          s.appendChild(g);
        } else s.appendChild(el('div', 'rule'));
        if (c.credit) { const p = el('p', 'credit'); p.appendChild(amp(c.credit)); s.appendChild(p); }
        return s;
      }
      case 'qr': {
        s = el('div', 'slide qr-slide'); targetEnergy = 0.45;
        const t = el('div', 'qr-tile'); const img = el('img'); img.src = '../photos/screen/qr.svg'; img.alt = 'QR code for ' + c.url; t.appendChild(img); s.appendChild(t);
        const r = el('div'); r.appendChild(el('p', 'kicker', c.kicker || 'Scan the QR on your table'));
        r.appendChild(titleEl(c.title)); r.appendChild(el('div', 'url', c.url));
        const ul = el('ol', c.steps ? 'moments steps' : 'moments'); (c.steps || c.moments).forEach(m => ul.appendChild(el('li', '', m))); r.appendChild(ul);
        s.appendChild(r); return s;
      }
      case 'names': {
        s = el('div', 'slide names-slide'); targetEnergy = 0.5;
        s.appendChild(el('p', 'kicker', c.group || 'Wedding Entourage'));
        s.appendChild(titleEl(c.title));
        const many = c.names.length > 5 && !c.roles;
        const ul = el('div', 'nlist' + (c.dense ? ' dense' : '') + (c.roles || c.captions ? ' two' : '') + (c.captions ? ' stack' : '') + (c.names.length <= 2 && !c.captions ? ' big' : ''));
        c.names.forEach((pair, k) => {
          const d = el('div', 'n');
          if (c.captions) d.appendChild(el('span', 'cap', c.captions[k]));
          if (c.roles) { d.appendChild(document.createTextNode(pair[0])); d.appendChild(el('span', 'role', pair[1])); }
          else if (c.captions) { d.appendChild(document.createTextNode(pair[0])); d.appendChild(document.createElement('br')); d.appendChild(amp('& ' + pair[1])); }
          else d.appendChild(amp(pair.join(' & ')));
          ul.appendChild(d);
        });
        if (many && !c.dense) ul.style.gap = '10px';
        s.appendChild(ul); return s;
      }
      // Tommy's reveal, one press: the date, then the civil wedding film, then the short
      // clip looping with the date until the next cue, however long he talks. Silent, because
      // he is speaking over the live piano. A missing or broken video falls back to the photo.
      case 'reveal': {
        s = el('div', 'slide reveal-slide'); targetEnergy = 0.9; release(PREVIEW ? 8 : 22);
        const still = document.body.classList.contains('still');
        const phase = (p) => { s.dataset.phase = p; };
        const clip = (src) => { const v = el('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = src; return v; };
        const open = el('div', 'rv-date');
        open.appendChild(el('p', 'kicker', 'The day we made it official')); open.appendChild(el('div', 'date', c.date)); s.appendChild(open);
        const hold = el('div', 'rv-hold'), print = el('div', 'print'), txt = el('div', 'rv-txt');
        txt.appendChild(el('div', 'date', c.date)); txt.appendChild(el('p', 'sub', 'Happy 2nd anniversary, Tommy & Jeyan'));
        hold.appendChild(print); hold.appendChild(txt); s.appendChild(hold);
        const photo = () => { const img = el('img'); img.src = c.photo; img.alt = 'Civil wedding'; print.replaceChildren(img); hold.classList.add('photo'); };
        let loop = null, film = null;
        if (c.loop) { loop = clip(c.loop); loop.loop = true; loop.addEventListener('error', () => { loop = null; photo(); }); print.appendChild(loop); } else photo();
        const toHold = () => { if (s.dataset.phase === 'hold') return; phase('hold'); if (loop) loop.play().catch(() => {}); };
        if (still) { if (loop) loop.addEventListener('loadedmetadata', () => { loop.currentTime = 2; }, { once: true }); phase('hold'); return s; }
        phase('date');
        if (c.film) {
          film = clip(c.film); film.className = 'rv-film'; s.appendChild(film);
          film.addEventListener('error', () => { film = null; if (s.dataset.phase === 'film') toHold(); });
          film.addEventListener('ended', toHold);
        }
        setTimeout(() => {
          if (s !== current) return;
          if (!film) return toHold();
          film.play().then(() => phase('film')).catch(toHold);
          setTimeout(() => { if (s === current) toHold(); }, (film.duration || 29) * 1000 + 2500); // stuck film: never leave it frozen
        }, (c.dateSecs || 4) * 1000);
        s._stop = () => { [film, loop].forEach(v => { if (v) v.pause(); }); };
        return s;
      }
      case 'video': {
        s = el('div', 'slide video-slide'); targetEnergy = 0.2;
        const v = el('video'); v.playsInline = true; v.preload = 'auto'; v.muted = PREVIEW || videoMuted; v.volume = videoVolume;
        const src = fileURL[c.id] || c.src;
        const ph = el('div', 'ph');
        ph.appendChild(el('p', 'kicker', 'AVP placeholder'));
        ph.appendChild(titleEl(c.title));
        const pp = el('p'); pp.appendChild(document.createTextNode('Video file to come. Save it as ')); pp.appendChild(el('code', '', 'show-r8m3/' + c.src));
        pp.appendChild(document.createTextNode(', or use Load file on the control page.')); ph.appendChild(pp);
        if (c.note) ph.appendChild(el('p', '', c.note));
        if ('avpmusic' in c) { // the song under the AVP: '' = not chosen yet
          const m = el('div', 'ph-music' + (c.avpmusic ? '' : ' tbd'));
          const eq = el('span', 'eq'); for (let k = 0; k < 4; k++) eq.appendChild(el('i')); m.appendChild(eq);
          m.appendChild(el('span', 'lbl', 'Music')); m.appendChild(el('span', 'song', c.avpmusic || 'Song to follow'));
          ph.appendChild(m);
        }
        ph.hidden = true;
        v.addEventListener('error', () => {
          v.dataset.err = '1'; v.hidden = true; reportVideo();
          if (c.monogramIfMissing) { const m = mono(); s.className = m.className + (s.classList.contains('on') ? ' on' : ''); s.replaceChildren(...m.childNodes); } // guests never see that a film was planned
          else ph.hidden = false;
        });
        v.addEventListener('play', reportVideo); // the control page pauses its music right away
        v.addEventListener('ended', () => { reportVideo(); v.classList.add('done'); setTimeout(() => { if (video === v && v.ended) { v.style.transition = 'opacity 1s'; v.style.opacity = '0'; } }, 200); });
        if (document.body.classList.contains('still')) v.addEventListener('loadedmetadata', () => { v.currentTime = Math.min(8, v.duration / 3); }, { once: true }); // stills / PDF: a frame from inside the video, not its black first frame
        v.src = src;
        s.appendChild(v); s.appendChild(ph);
        video = v; videoCue = c.id;
        setTimeout(() => { if (video === v && !v.dataset.err) v.play().catch(() => {}); }, 600);
        clearInterval(statusTimer); statusTimer = setInterval(reportVideo, 500);
        return s;
      }
      case 'lyrics': {
        s = el('div', 'slide lyrics-slide'); targetEnergy = 0.45;
        if (c.bg === 'photos') kenBurns(s, 9000);
        s._lyr = c; updateLyric(s, step); return s;
      }
      case 'photos':
        s = el('div', 'slide photos-slide'); targetEnergy = 0.3; kenBurns(s, 8000); return s;
      case 'party':
        s = el('div', 'slide photos-slide party'); targetEnergy = 1; kenBurns(s, 6000);
        { const t = el('div', 'party-title'); t.appendChild(el('h1', 'title script', 'Cheers. Music. Dance.')); t.appendChild(tags()); s.appendChild(t); }
        return s;
      case 'photowall': {
        s = el('div', 'slide wall-slide'); targetEnergy = 0.4;
        photoGame(s, c); return s;
      }
    }
    return mono();
  }
  // One stanza: "# label" lines and the "J:", "T:", "B:" singer tags are for the control page only.
  function fillLyric(box, text) {
    box.textContent = '';
    text.split(/\n/).forEach(line => {
      if (/^\s*#/.test(line)) return;
      const m = line.match(/^\s*([JTB]):\s*(.*)$/);
      const d = el('div', '', m ? m[2] : line); // singer tags are for the control page only
      box.appendChild(d);
    });
  }
  // While the song leads, the line being sung is bright and the others wait dimmed.
  let line = -1, lyricStep = 0; // lyricStep: the slide whose words are up (they change mid-fade)
  function paintLine() {
    const box = current && current.querySelector('.lyric'); if (!box) return;
    box.classList.toggle('led', line >= 0 || line === -2);
    Array.from(box.children).forEach((d, k) => d.classList.toggle('sung', line === -2 || k === line));
  }
  function updateLyric(s, step) {
    const c = s._lyr; const st = S.stanzas(c.lyrics); const L = S.LYR[c.lyrics] || {};
    s.classList.toggle('title-step', step === 0);
    let box = s.querySelector('.lyric');
    const text = step === 0 ? null : (st[step - 1] || '');
    if (step === 0) {
      s.querySelectorAll('.lyric,.song,.kicker,.title,.sub').forEach(n => n.remove());
      s.appendChild(el('p', 'kicker', 'Now performing'));
      s.appendChild(titleEl(L.title || c.song)); s.appendChild(el('p', 'sub', c.by));
      return;
    }
    s.querySelectorAll('.kicker,.title,.sub').forEach(n => n.remove());
    if (!s.querySelector('.song')) s.appendChild(el('div', 'song', (L.title || c.song)));
    if (!box) { box = el('div', 'lyric'); s.appendChild(box); }
    const ph = S.isPlaceholder(text);
    const still = document.body.classList.contains('still');
    box.style.opacity = still ? 1 : 0;
    setTimeout(() => { if (ph) box.textContent = 'Lyrics to follow: ' + (L.title || c.song); else fillLyric(box, text); box.classList.toggle('ph-l', ph); box.style.opacity = 1; lyricStep = step; paintLine(); }, still ? 0 : 250);
  }

  // ---- render state ---------------------------------------------------------
  const VIEWS = { wall: { id: '__wall', kind: 'photowall', show: 'wall' }, lanterns: { id: '__lanterns', kind: 'photowall', show: 'lanterns' } };
  let state = { i: 0, step: 0, black: false, mono: false };
  let stateAt = 0; // when the state on screen was chosen (see the 'state' message below)
  let shownKey = null, shownStep = 0, current = null;
  function render(st) {
    st = S.clamp(st);
    state = st;
    black.classList.toggle('on', !!st.black);
    // Photo wall and Leaderboard work like Monogram: over the cue, until pressed again.
    const c = st.mono ? { id: '__mono', kind: 'standby' } : VIEWS[st.view] || CUES[st.i];
    const key = c.id;
    if (key === shownKey && current) {
      // The control page re-sends the same state every 2 s (connection check): only a new
      // lyric slide may fade, or the words blink each time.
      if (c.kind === 'lyrics' && st.step !== shownStep) { shownStep = st.step; updateLyric(current, st.step); }
      return;
    }
    shownStep = st.step;
    // leaving a video: stop it
    if (video && videoCue !== key) { try { video.pause(); } catch (e) {} video = null; videoCue = null; clearInterval(statusTimer); reportVideo(); }
    // Only the slide that is fading out may stay with the new one. Anything older is gone now:
    // when the screen window was in the background, Chrome held its frames and slowed its timers,
    // so old slides could pile up and come back on screen together.
    layer.querySelectorAll('.slide').forEach(n => { if (n !== current) n.remove(); });
    const s = build(c, st.step);
    layer.appendChild(s);
    if (document.body.classList.contains('still') || document.hidden) s.classList.add('on');
    else requestAnimationFrame(() => requestAnimationFrame(() => { if (s === current) s.classList.add('on'); }));
    const old = current; current = s; shownKey = key;
    if (old) {
      old.classList.remove('on');
      if (old._stop) setTimeout(old._stop, 1000); // after the fade
      if (document.hidden) old.remove(); // nobody sees the fade, and a slowed timer would leave it behind
      else setTimeout(() => old.remove(), 1100);
    }
  }
  // Back from the background: drop anything left over and make sure the live slide is lit.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !current) return;
    layer.querySelectorAll('.slide').forEach(n => { if (n !== current) n.remove(); });
    current.classList.add('on');
  });

  // ---- messaging --------------------------------------------------------------
  function send(msg) { S.post([opener, parentWin], msg); }
  S.on((msg) => {
    if (msg.type === 'state') {
      if (PREVIEW && msg.target === 'screen') return;
      // Follow only the newest choice. With two control pages open, each one answers the
      // screen's 2 s hello with its own slide, and the wall flipped between them (flashing).
      const at = msg.at || 0;
      if (at < stateAt) return;
      stateAt = at;
      if (!PREVIEW && typeof msg.videoMuted === 'boolean') {
        videoMuted = msg.videoMuted;
        if (video) video.muted = videoMuted;
      }
      if (Number.isFinite(msg.videoVolume)) videoVolume = msg.videoVolume;
      if (Number.isFinite(msg.line)) line = msg.line;
      else if (msg.state.i !== state.i || msg.state.step !== state.step) line = -1;
      render(msg.state);
      if (lyricStep === shownStep) paintLine();
    } else if (msg.type === 'video' && video) {
      if (PREVIEW && msg.cmd !== 'pause' && msg.cmd !== 'seek' && msg.cmd !== 'restart' && msg.cmd !== 'play') return;
      if (msg.cmd === 'play') video.play().catch(() => {});
      if (msg.cmd === 'pause') video.pause();
      if (msg.cmd === 'restart') { video.style.opacity = '1'; video.currentTime = 0; video.play().catch(() => {}); }
      if (msg.cmd === 'seek') {
        video.classList.remove('done');
        video.style.opacity = '1';
        video.currentTime = Math.max(0, msg.t);
      }
      if (msg.cmd === 'mute' && !PREVIEW) video.muted = videoMuted = msg.muted;
      if (msg.cmd === 'volume' && !PREVIEW) video.volume = videoVolume = msg.v;
      reportVideo();
    } else if (msg.type === 'file') {
      if (fileURL[msg.id]) URL.revokeObjectURL(fileURL[msg.id]);
      fileURL[msg.id] = URL.createObjectURL(msg.file);
      if (shownKey === msg.id) { shownKey = null; render(state); }
    } else if (msg.type === 'photopw') {
      if (msg.pw !== photoPw) { photoPw = msg.pw; if (current && current._sendPw) current._sendPw(); }
    } else if (msg.type === 'ping' && !PREVIEW) {
      send({ type: 'hello', state });
    }
  });

  // keyboard / clicker on the screen window itself
  addEventListener('keydown', (e) => {
    if (PREVIEW) return;
    let st = null;
    if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) st = S.next(state);
    else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) st = S.prev(state);
    else if (e.key === 'b' || e.key === 'B' || e.key === '.') st = Object.assign({}, state, { black: !state.black });
    else if (e.key === 'm' || e.key === 'M') st = Object.assign({}, state, { mono: !state.mono });
    else if (e.key === 'p' || e.key === 'P') st = S.view(state, 'wall');
    else if (e.key === 'l' || e.key === 'L') st = S.view(state, 'lanterns');
    else if (e.key === 'f' || e.key === 'F') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); return; }
    if (st) {
      e.preventDefault(); stateAt = Math.max(Date.now(), stateAt + 1); render(st); send({ type: 'screen-nav', state: st, at: stateAt });
      try { localStorage.setItem('tj-show-state', JSON.stringify(st)); localStorage.setItem('tj-show-at', String(stateAt)); } catch (x) {}
    }
  });

  // cursor auto-hide
  let ct; addEventListener('mousemove', () => { document.body.classList.add('cursor'); clearTimeout(ct); ct = setTimeout(() => document.body.classList.remove('cursor'), 2500); });

  // start
  if (!PREVIEW) {
    gate.hidden = false;
    gate.addEventListener('click', () => { gate.hidden = true; document.documentElement.requestFullscreen().catch(() => {}); if (video) video.play().catch(() => {}); });
    try { const saved = JSON.parse(localStorage.getItem('tj-show-state') || 'null'); if (saved && !opener) state = saved; } catch (e) {}
  }
  // ?cue=<id or number>&step=<n>: open straight on one cue (testing, stills export). ?still hides the start prompt.
  if (qs.get('cue')) {
    const q = qs.get('cue'); const i = CUES.findIndex(c => c.id === q || String(c.n) === q);
    if (i >= 0) state = { i, step: +(qs.get('step') || 0), black: false, mono: false };
  }
  if (qs.has('still')) { gate.hidden = true; document.body.classList.add('still'); }
  render(state);
  send({ type: 'hello', state, preview: PREVIEW });
})();
