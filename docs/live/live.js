/* The LED wall on a guest's phone. live.tomyjeyan.com (workers/follow) sends the
 * current slide; this page draws it. It only listens. */
(function () {
  const $ = (id) => document.getElementById(id);
  const main = $('slide'), conn = $('conn'), foot = $('foot');
  const q = new URLSearchParams(location.search).get('server');
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const URL_ = q && local && /^wss?:\/\//.test(q) ? q : 'wss://live.tomyjeyan.com/ws';

  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  // "&" in gold italics, like the wall
  function amp(n, text) {
    text.split(/(&)/).forEach((p) => n.appendChild(p === '&' ? el('span', 'amp', '&') : document.createTextNode(p)));
    return n;
  }

  // ---- slides --------------------------------------------------------------
  let shown = '', cur = null, vid = null, clock = null; // clock = {t, paused, at}: where the wall's video is

  function draw(s) {
    vid = null;
    const f = document.createDocumentFragment(), add = (n) => { f.appendChild(n); return n; };
    if (s.kick) add(el('p', 'kick', s.kick));
    if (s.k === 'title') {
      add(amp(el('h1'), s.t));
      if (s.sub) add(amp(el('p', 'sub'), s.sub));
      if (s.credit) add(amp(el('p', 'credit'), s.credit));
      add(el('div', 'rule'));
    } else if (s.k === 'names') {
      add(amp(el('h1', 'small'), s.t));
      const ul = add(el('ul', 'names'));
      s.names.forEach((n) => {
        const li = ul.appendChild(el('li'));
        if (n.cap) li.appendChild(el('small', '', n.cap));
        li.appendChild(document.createTextNode(n.a));
        if (n.b) { li.appendChild(el('br')); amp(li, '& ' + n.b); }
        if (n.role) li.appendChild(el('small', '', n.role));
      });
    } else if (s.k === 'lyrics') {
      add(el('p', 'kick', s.t.split(':')[0]));
      const d = add(el('div', 'lyric'));
      s.lines.forEach((l) => d.appendChild(el('p', '', l)));
    } else if (s.k === 'video') {
      const kick = add(el('p', 'kick', 'Now on the big screen'));
      const h = add(amp(el('h1'), s.t));
      if (s.src) {
        const b = add(el('button', 'btn', 'Watch on this phone')); b.type = 'button';
        const note = add(el('p', 'note', 'No sound. Uses up to ' + s.mb + ' MB of data.'));
        b.addEventListener('click', () => { if (vid) stop(); else watch(s, b, note, kick, h); });
      }
    } else if (s.k === 'qr') {
      add(el('h1', '', s.t));
      const l = add(el(s.ordered ? 'ol' : 'ul', 'list'));
      s.list.forEach((x) => l.appendChild(el('li', '', x)));
      const a = add(el('a', 'btn', 'Open the photo page')); a.href = '../photos/';
    } else if (s.k === 'wall') {
      add(el('h1', '', 'Look at the big screen'));
      add(el('p', 'sub', 'Your photos are up there now'));
      const a = add(el('a', 'btn', 'Share a photo or vote')); a.href = '../photos/';
    } else {
      const d = el('div'); d.innerHTML = window.TJLogo(); add(d.firstElementChild);
      add(amp(el('p', 'names2'), 'Tommy & Jeyan'));
    }
    main.replaceChildren(f);
    scrollTo(0, 0);
  }

  function show(s) {
    const key = JSON.stringify(s);
    if (key === shown) return;
    const first = !shown;
    shown = key; cur = s;
    if (first) { draw(s); return; }
    main.classList.add('out');
    setTimeout(() => { if (cur === s) { draw(s); main.classList.remove('out'); } }, 250);
  }

  // ---- the silent copy of a video, kept beside the wall ----------------------
  const wallTime = () => clock.t + (clock.paused ? 0 : (performance.now() - clock.at) / 1000);
  function watch(s, b, note, kick, h) {
    vid = el('video');
    vid.muted = true; vid.playsInline = true; vid.preload = 'auto'; vid.setAttribute('aria-label', s.t + ', no sound');
    vid.src = 'media/' + s.src;
    const mine = vid;
    vid.addEventListener('error', () => { if (vid === mine) { stop(); main.querySelector('.note').textContent = 'The video didn’t load. Tap to try again.'; } });
    vid.addEventListener('loadedmetadata', follow);
    main.insertBefore(vid, h);
    kick.hidden = true; h.classList.add('small');
    b.textContent = 'Stop video'; b.classList.add('ghost');
    note.textContent = 'Sound comes from the hall speakers';
    follow();
  }
  function stop() { const v = vid; vid = null; if (v) { v.pause(); v.removeAttribute('src'); v.load(); } draw(cur); }
  function follow() {
    if (!vid || !clock) return;
    const t = vid.duration ? Math.min(wallTime(), vid.duration - 0.05) : wallTime();
    // Jump only for a real gap, and not while a jump is still loading, or a slow phone never catches up
    if (vid.readyState >= 1 && !vid.seeking && Math.abs(vid.currentTime - t) > (clock.paused ? 0.3 : 1.5)) vid.currentTime = t;
    if (clock.paused) vid.pause();
    else if (vid.paused && !vid.ended) vid.play().catch(() => {});
  }
  setInterval(follow, 4000);

  // ---- the connection ----------------------------------------------------------
  let ws = null, tries = 0, timer = 0, pong = 0, on = false;
  function status(idle) {
    const live = on && ws && ws.readyState === 1;
    conn.className = live ? 'ok' : '';
    conn.textContent = live ? 'Live' : idle ? 'Not started' : shown ? 'Reconnecting' : 'Connecting';
    foot.textContent = live ? 'Changes by itself with the big screen' : idle ? 'This page starts with the program' : 'Weak signal. This may be a little behind.';
  }
  function connect() {
    clearTimeout(timer);
    const s = new WebSocket(URL_);
    ws = s;
    pong = Date.now();
    s.onmessage = (e) => {
      if (ws !== s) return;
      pong = Date.now(); tries = 0;
      if (e.data === 'pong') return;
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      on = !!m.on;
      clock = m.video ? { t: m.video.t, paused: m.video.paused, at: performance.now() } : null;
      show(m.idle ? { k: 'mono' } : m.slide);
      status(m.idle);
      follow();
    };
    s.onclose = () => { if (ws === s) lost(); };
  }
  function lost() {
    const s = ws; ws = null;
    if (s) { try { s.close(); } catch (e) {} }
    status();
    // Spread out, so a whole hall of phones doesn't come back in the same second
    clearTimeout(timer);
    timer = setTimeout(connect, Math.min(15000, 1000 * Math.pow(2, tries++)) * (0.5 + Math.random()));
  }
  setInterval(() => {
    if (!ws) return;
    if (Date.now() - pong > 32000) { lost(); return; }
    if (ws.readyState === 1) ws.send('ping');
  }, 15000);
  function back() { if (document.hidden) return; awake(); if (!ws || ws.readyState > 1 || Date.now() - pong > 20000) { tries = 0; const s = ws; ws = null; if (s) s.close(); connect(); } }
  document.addEventListener('visibilitychange', back);
  addEventListener('online', back);
  addEventListener('pageshow', (e) => { if (e.persisted) back(); });

  // Keep the screen on while this page is open, where the phone allows it
  function awake() { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); }

  draw({ k: 'mono' });
  status(); awake(); connect();
})();
