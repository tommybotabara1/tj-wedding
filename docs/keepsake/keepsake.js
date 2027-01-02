/* The keepsake sections on the home page: Our Films, The Big Screen, EL YOU, The Program.
 * The home page's own script opens and closes the panels; this fills them.
 * How We Made It (made/) has Run the show right on the page: there #p-wall is a plain block, not a dialog. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var ROOT = new URL('../', document.currentScript.src).href, BASE = ROOT + 'keepsake/';
  var INLINE = !$('p-wall').showModal;
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  function icon(id) { var s = el('span'); s.innerHTML = '<svg aria-hidden="true"><use href="#' + id + '"/></svg>'; return s.firstChild; }
  function setIcon(btn, id) { btn.querySelector('use').setAttribute('href', '#' + id); }
  function clock(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }

  /* ---- one thing plays at a time, and the page's guitar rests meanwhile ---- */
  var resting = false, media = [];
  function own(m) {
    media.push(m);
    m.addEventListener('play', function () {
      media.forEach(function (o) { if (o !== m) o.pause(); });
      if (window.TJMusic && TJMusic.playing()) { resting = true; TJMusic.pause(); }
    });
    return m;
  }
  function drop(m) { m.pause(); media = media.filter(function (o) { return o !== m; }); m.remove(); }
  function quiet() {
    media.forEach(function (m) { m.pause(); });
    if (resting) { resting = false; TJMusic.play(); }
  }
  /* true if the visitor has the site's music on, so new music may start by itself */
  function musicOn() { return resting || !!(window.TJMusic && TJMusic.playing()); }

  var loads = {};
  function need(src) {
    return loads[src] || (loads[src] = new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = src; s.onload = ok;
      s.onerror = function () { delete loads[src]; s.remove(); no(); };
      document.head.appendChild(s);
    }));
  }
  function oops(box, again) {
    var b = el('button', 'btn ghost', 'It didn’t load. Tap to try again.'); b.type = 'button';
    b.onclick = again; box.replaceChildren(b);
  }

  /* ---- a film: its picture, then the video in its place ---- */
  var FILMS = {
    'tj-love-story': ['3:00', 'The TJ Love Story', 'How we got here'],
    'the-journey': ['4:30', 'The Journey', 'Our US trip. Edited by Axl, original score by Franco'],
    'civil-wedding': ['0:29', 'I Do', 'Our civil wedding, December 27, 2024. No sound'],
    'father-daughter': ['3:26', 'Father & Daughter', 'Jeyan growing up, set to our own music'],
    'mother-son': ['3:12', 'Mother & Son', 'Tommy growing up, set to our own music'],
    'messages-from-afar': ['2:29', 'Messages from Afar', 'Family who sent their love from far away'],
    'save-the-date': ['0:48', 'Save the Date', 'Filmed and edited by Axl']
  };
  function poster(name, onplay) {
    var f = FILMS[name], b = el('button', 'fp'), i = el('i');
    b.type = 'button'; b.setAttribute('aria-label', 'Play ' + f[1] + ', ' + f[0]);
    var img = el('img'); img.src = BASE + 'posters/' + name + '.webp'; img.alt = ''; img.decoding = 'async';
    i.appendChild(icon('ic-play'));
    b.append(img, i, el('u', '', f[0]));
    b.onclick = function () {
      var v = own(el('video'));
      v.controls = true; v.playsInline = true; v.preload = 'auto';
      v.poster = img.src; v.setAttribute('aria-label', f[1]);
      v.src = name === 'save-the-date' ? ROOT + 'video/save-the-date.mp4' : BASE + 'media/' + name + '.mp4';
      v.addEventListener('error', function () { if (v.isConnected) { v.replaceWith(b); drop(v); b.querySelector('u').textContent = 'Try again'; } });
      b.replaceWith(v); v.focus();
      var p = v.play(); if (p) p.catch(function () {}); /* the controls are there to start it */
      if (onplay) onplay(v, b);
    };
    return b;
  }

  var open = {};
  open['p-film'] = function () {
    var box = $('films'), playing = null;
    if (box.firstChild) return;
    Object.keys(FILMS).forEach(function (name, n) {
      var row = el('div', 'fl' + (n ? '' : ' big')), words = el('div');
      words.append(el('h4', '', FILMS[name][1]), el('p', '', FILMS[name][2]));
      row.append(poster(name, function (v, b) {
        if (playing && playing.v.isConnected) { playing.v.replaceWith(playing.b); drop(playing.v); if (playing.n) playing.row.classList.remove('big'); }
        playing = { v: v, b: b, row: row, n: n };
        row.classList.add('big'); row.scrollIntoView({ block: 'nearest' });
      }), words);
      box.appendChild(row);
    });
  };

  /* ---- The Big Screen ---- */
  var at = 0, slides = null, bed = null, wallVideo = null;
  function amp(n, text) {
    text.split(/(&)/).forEach(function (p) { n.appendChild(p === '&' ? el('span', 'amp', '&') : document.createTextNode(p)); });
    return n;
  }
  function draw(s) {
    var d = el('div'), add = function (n) { d.appendChild(n); return n; };
    if (s.kick) add(el('p', 'kick', s.kick));
    if (s.k === 'title') {
      add(amp(el('h3'), s.t));
      if (s.sub) add(amp(el('p', 'sub'), s.sub));
      if (s.credit) add(amp(el('p', 'credit'), s.credit));
      add(el('div', 'rule'));
    } else if (s.k === 'names') {
      add(amp(el('h3', 'small'), s.t));
      var ul = add(el('ul'));
      s.names.forEach(function (n) {
        var li = ul.appendChild(el('li'));
        if (n.cap) li.appendChild(el('small', '', n.cap));
        li.appendChild(document.createTextNode(n.a));
        if (n.b) { li.appendChild(el('br')); amp(li, '& ' + n.b); }
        if (n.role) li.appendChild(el('small', '', n.role));
      });
    } else if (s.k === 'lyrics') {
      add(el('p', 'kick', 'The words')); add(el('h3', 'small', s.t));
      s.st.forEach(function (st) { var g = add(el('div', 'st')); st.forEach(function (l) { g.appendChild(el('p', '', l)); }); });
    } else if (s.k === 'video') {
      add(el('p', 'kick', 'On the big screen'));
      add(poster(s.film, function (v) { wallVideo = v; }));
      add(amp(el('h3', 'small'), s.t));
      if (s.sub) add(el('p', 'sub', s.sub));
    } else {
      add(el('div')).innerHTML = window.TJLogo();
      add(amp(el('h3', 'small'), 'Tommy & Jeyan')).style.marginTop = '20px';
    }
    return d;
  }
  function go(n) {
    if (!slides) return;
    at = Math.max(0, Math.min(slides.length - 1, n));
    /* the instrumental comes back when a film that stopped it is left behind */
    var back = wallVideo && wallVideo.bedWas;
    if (wallVideo) { drop(wallVideo); wallVideo = null; }
    if (back) play(bed);
    if (running) { step = 0; over = ''; if (singing) { sing(false); bed.pause(); } runShow(); return; }
    $('wall-slide').replaceChildren(draw(slides[at])); $('wall-slide').scrollTop = 0;
    $('wall-count').textContent = (at + 1) + ' of ' + slides.length;
    $('wall-bar').style.width = (at + 1) / slides.length * 100 + '%';
    $('wall-prev').disabled = at === 0; $('wall-next').disabled = at === slides.length - 1;
  }
  function play(m) { var p = m.play(); if (p) p.catch(function () {}); }

  /* Run the show: the real LED wall page (show-r8m3/screen.html), driven by a copy of our remote,
   * beside what a guest's phone showed. Nothing here reaches the booth or anyone else's screen. */
  var running = true, step = 0, over = '', wall = null, wallReady = false, CUE = {}, sent = 0, singing = false, line = -2;
  function steps(s) { return s.k === 'lyrics' ? 1 + s.st.length : 1; }
  function label(s) { return s.k === 'mono' ? 'Our monogram' : s.kick && s.kick !== 'Wedding Entourage' && s.t !== 'Tommy & Jeyan' ? s.t + ' · ' + s.kick : s.t; }
  function tell(s) {
    if (!wallReady || !wall) return;
    var film = s.k === 'video';
    /* the wall's own films are the full-size files, so a film plays from the small copy laid over it */
    wall.contentWindow.postMessage({ __tj: 1, type: 'state', at: Date.now() + (++sent) / 1000, mid: 'keep-' + Date.now() + '-' + sent,
      line: line, state: { i: film ? 0 : CUE[s.id], step: step, black: over === 'black' || film, mono: over === 'mono', view: '' } }, location.origin);
  }
  function guest(s) {
    var box = $('gp'), d;
    if (s.id === 'reveal') {
      d = draw({ k: 'mono' }); d.appendChild(el('p', 'gp-note', 'Phones only showed our logo here, so the civil wedding stayed a surprise.'));
    } else if (s.k === 'video') {
      d = el('div'); d.appendChild(el('p', 'kick', 'Now on the big screen')); d.appendChild(amp(el('h3'), s.t));
      d.appendChild(el('p', 'gp-note', 'Guests could also watch it here, without sound.'));
    } else if (s.k === 'lyrics' && step) {
      d = el('div'); d.appendChild(el('p', 'kick', 'EL YOU'));
      var st = d.appendChild(el('div', 'st')); s.st[step - 1].forEach(function (l) { st.appendChild(el('p', '', l)); });
    } else if (s.k === 'lyrics') {
      d = draw({ k: 'title', kick: 'Now performing', t: s.t, sub: s.sub });
    } else d = draw(s);
    box.replaceChildren(d); box.scrollTop = 0;
  }
  function key(text, cls, fn, icon2, off) {
    var b = el('button', cls); b.type = 'button'; b.disabled = !!off; b.dataset.k = text;
    if (icon2) { var i = el('span'); i.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icon2 + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'; b.appendChild(i.firstChild); }
    b.appendChild(el('span', '', text)); b.onclick = fn; return b;
  }
  /* as on the night: while the song plays, it turns the lyrics by itself */
  function sing(on) {
    singing = on; line = on ? -1 : -2;
    if (on) { var l = step && TJ_KEEP.song[step - 1].l[0]; bed.currentTime = l ? l[2] : 0; play(bed); }
  }
  function follow() {
    if (!singing || !running || over || bed.paused) return;
    var t = bed.currentTime + 0.15, n = 0, k = -1;
    TJ_KEEP.song.forEach(function (st, i) { st.l.forEach(function (l, j) { if (l[2] <= t) { n = i + 1; k = j; } }); });
    if (n === step && k === line) return;
    var turn = n !== step; step = n; line = k;
    if (turn) runShow(); else tell(slides[at]);
  }
  function move(d) {
    var s = slides[at];
    if (!over && step + d >= 0 && step + d < steps(s)) { step += d; if (singing) sing(!bed.paused); return runShow(); }
    if (over) { over = ''; }
    if (at + d < 0 || at + d >= slides.length) return runShow();
    go(at + d);
    if (d < 0 && steps(slides[at]) > 1) { step = steps(slides[at]) - 1; runShow(); }
  }
  function remote(s) {
    var box = $('rm'), had = box.contains(document.activeElement) && document.activeElement.dataset.k;
    var now = el('div', 'rm-card rm-on'), nx = slides[at + 1], more = step + 1 < steps(s);
    now.appendChild(el('p', 'rm-l', 'On the LED now'));
    now.appendChild(el('p', 'rm-now', over === 'black' ? 'Black screen' : over === 'mono' ? 'Our monogram' : label(s)));
    if (steps(s) > 1) now.appendChild(el('p', 'rm-sub', step ? 'Lyrics ' + step + ' of ' + (steps(s) - 1) : 'Title'));
    var next = el('div', 'rm-card');
    next.appendChild(el('p', 'rm-l', 'Next'));
    next.appendChild(el('p', 'rm-next', more ? 'Lyrics ' + (step + 1) + ' of ' + (steps(s) - 1) : nx ? label(nx) : 'That’s the end of the show'));
    var g = el('div', 'rm-go');
    g.append(key('Back', '', function () { move(-1); }, 'M15 5l-7 7 7 7', !at && !step && !over),
             key('Next', 'nx', function () { move(1); }, 'M9 5l7 7-7 7', !nx && !more && !over));
    var q = el('div', 'rm-q');
    [['Black screen', 'black', 'M3 4h18v14H3z M8 21h8 M4 17L20 5'], ['Monogram', 'mono', 'M12 2Q12 12 2 12Q12 12 12 22Q12 12 22 12Q12 12 12 2Z']].forEach(function (o) {
      var b = key(o[0], '', function () { over = over === o[1] ? '' : o[1]; runShow(); }, o[2]); b.setAttribute('aria-pressed', over === o[1]); q.appendChild(b);
    });
    var lyr = s.k === 'lyrics', on = !bed.paused && (!lyr || singing);
    var m = key(on ? 'Pause the music' : lyr ? 'Play EL YOU and the lyrics' : 'Play the music', 'rm-music', function () {
      if (on) { bed.pause(); singing = false; line = -2; } else if (lyr) sing(true); else play(bed);
      runShow();
    }, on ? 'M8 5v14 M16 5v14' : 'M7 4v16l13-8z'); m.dataset.k = 'music'; q.appendChild(m);
    var j = el('label', 'rm-jump'), sel = el('select'); j.appendChild(el('span', '', 'Jump to a part'));
    slides.forEach(function (x, i) { var o = el('option', '', (i + 1) + '. ' + label(x)); o.value = i; sel.appendChild(o); });
    sel.value = at; sel.dataset.k = 'jump'; sel.onchange = function () { go(+sel.value); }; j.appendChild(sel);
    box.replaceChildren(now, next, g, q, j);
    if (had) { var f = box.querySelector('[data-k="' + had + '"]'); if (f) (f.disabled ? box.querySelector('button:not(:disabled)') : f).focus(); }
  }
  function film(s) {
    var old = $('led').querySelector('.led-film'); if (old) old.remove();
    if (s.k !== 'video' || over) { if (wallVideo) { drop(wallVideo); wallVideo = null; } return; }
    var f = el('div', 'led-film'); f.appendChild(poster(s.film, function (v) { wallVideo = v; })); $('led').appendChild(f);
  }
  var shownFilm = null;
  function runShow() {
    var s = slides[at], k = at + over;
    if (!INLINE) {
      $('wall-count').textContent = (at + 1) + ' of ' + slides.length;
      $('wall-bar').style.width = (at + 1) / slides.length * 100 + '%';
    }
    if (k !== shownFilm || s.k !== 'video') film(s);
    shownFilm = k;
    tell(s); remote(s); guest(s);
  }
  function startWall() {
    if (wall) return;
    wall = el('iframe'); wall.title = 'The LED wall'; wall.tabIndex = -1; wall.src = ROOT + 'show-r8m3/screen.html?preview=1';
    wall.onload = function () { wallReady = true; if (slides) tell(slides[at]); };
    $('led').prepend(wall);
  }
  function stopWall() { singing = false; line = -2; if (wall) wall.remove(); wall = null; wallReady = false; }
  function mode(run) {
    running = run; $('p-wall').classList.toggle('running', run);
    document.querySelectorAll('[data-wall]').forEach(function (b) { b.setAttribute('aria-pressed', (b.dataset.wall === 'run') === run); });
    shownFilm = null; if (!INLINE) $('wall-slide').replaceChildren(); var f = $('led').querySelector('.led-film'); if (f) f.remove();
    if (run) startWall(); else stopWall();
    go(at);
  }
  function side(n) {
    $('wall-run').dataset.side = n;
    document.querySelectorAll('[data-side][aria-pressed]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.side === n); });
  }
  open['p-wall'] = function () {
    if (!bed) {
      /* How We Made It already plays this same recording, so there the remote uses the page's own player */
      bed = own(INLINE ? $('elyou') : new Audio(BASE + 'media/el-you-instrumental.m4a'));
      if (!INLINE) { bed.loop = true; bed.volume = 0.6; }
      bed.addEventListener('timeupdate', follow);
      ['play', 'pause'].forEach(function (e) { bed.addEventListener(e, function () { if (slides && running && (INLINE || $('p-wall').open)) remote(slides[at]); }); });
      document.querySelectorAll('.run-pick [data-side]').forEach(function (b) { b.onclick = function () { side(b.dataset.side); }; });
      side('remote');
      /* note whether a film interrupted the instrumental (capture: before own() pauses it) */
      $('p-wall').addEventListener('play', function (e) { if (e.target.bedWas === undefined) e.target.bedWas = !bed.paused; }, true);
      document.addEventListener('keydown', function (e) { /* on the document: focus leaves the arrow that switches off at either end */
        if (!(INLINE ? $('p-wall').contains(e.target) : $('p-wall').open) || !slides || /^(VIDEO|SELECT)$/.test(e.target.tagName)) return;
        if (running) { if (e.key === 'ArrowRight') move(1); else if (e.key === 'ArrowLeft') move(-1); return; }
        if (e.key === 'ArrowRight') go(at + 1); else if (e.key === 'ArrowLeft') go(at - 1);
      });
      if (!INLINE) swiping();
    }
    if (musicOn()) play(bed);
    var load = function () {
      Promise.all([need(BASE + 'data.js?v=2'), need(ROOT + 'live/logo.js'), need(ROOT + 'show-r8m3/cues.js?v=20261227norom')]).then(function () {
        slides = TJ_KEEP.slides; TJ_CUES.forEach(function (c, i) { CUE[c.id] = i; }); mode(running);
      }, function () { oops(INLINE ? $('rm') : $('wall-slide'), load); });
    };
    load();
  };
  /* the home page's second tab, and the parts only the full-screen panel has */
  function swiping() {
      var btn = $('wall-music'), show = function () { btn.setAttribute('aria-pressed', !bed.paused); setIcon(btn, bed.paused ? 'ic-playbtn' : 'ic-pausebtn'); };
      bed.addEventListener('play', show); bed.addEventListener('pause', show);
      btn.onclick = function () { if (bed.paused) play(bed); else bed.pause(); };
      document.querySelectorAll('[data-wall]').forEach(function (b) { b.onclick = function () { mode(b.dataset.wall === 'run'); }; });
      $('p-wall').addEventListener('close', stopWall); /* a wall nobody is watching should not keep drawing */
      $('wall-prev').onclick = function () { go(at - 1); };
      $('wall-next').onclick = function () { go(at + 1); };
      var x = null, y = 0, sl = $('wall-slide');
      sl.addEventListener('touchstart', function (e) { x = e.touches.length === 1 && e.target.tagName !== 'VIDEO' ? e.touches[0].clientX : null; y = e.touches[0].clientY; }, { passive: true });
      sl.addEventListener('touchend', function (e) {
        if (x === null) return;
        var dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y; x = null;
        if (Math.abs(dx) > 45 && Math.abs(dx) > 1.5 * Math.abs(dy)) go(at + (dx < 0 ? 1 : -1));
      }, { passive: true });
  }

  /* ---- EL YOU: the song, with the words following it ---- */
  /* file, name, what it is, length; the full songs also have how far their words sit from the final song's (seconds) */
  var VERSIONS = [
    ['media/el-you.m4a', 'Final song', 'Our final song, with vocals', 452.6, 0],
    ['media/el-you-instrumental.m4a', 'Minus one', 'The minus one we sang to. Sing along', 452.6, 0],
    ['media/el-you-acoustic.m4a', 'Acoustic', 'Our practice version, no vocals', 447.8, -0.35],
    ['../audio/wedding-original-guitar.mp3', 'Our invitation', 'Relaxed guitar', 199.5],
    ['media/el-you-strumming.m4a', 'Our invitation', 'Strummed guitar', 199.5],
    ['media/el-you-no-guitars.m4a', 'Our invitation', 'No guitars', 199.5],
    ['media/el-you-journey.m4a', 'The Journey', 'From the US trip film Axl edited', 264.2]
  ];
  var song = null, ver = VERSIONS[0], lines = [], now = -1, touched = 0;
  function mark() {
    var t = song.currentTime, n = -1;
    lines.forEach(function (l, i) { if (l.t + ver[4] <= t + 0.15) n = i; });
    $('song-seek').value = t; $('song-now').textContent = clock(t);
    $('song-seek').setAttribute('aria-valuetext', clock(t));
    if (n === now || ver[4] === undefined) return;
    if (lines[now]) { lines[now].b.classList.remove('now'); lines[now].b.removeAttribute('aria-current'); }
    now = n;
    if (!lines[n]) return;
    lines[n].b.classList.add('now'); lines[n].b.setAttribute('aria-current', 'true');
    /* follow along, unless the reader is scrolling by hand */
    if (!song.paused && Date.now() - touched > 4000) {
      lines[n].b.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }
  open['p-song'] = function () {
    if (song) return;
    var btn = $('song-play'), seek = $('song-seek');
    song = own(new Audio()); song.preload = 'metadata'; song.src = BASE + 'media/el-you.m4a';
    var show = function () { btn.setAttribute('aria-label', song.paused ? 'Play EL YOU' : 'Pause EL YOU'); setIcon(btn, song.paused ? 'ic-playbtn' : 'ic-pausebtn'); };
    song.addEventListener('play', show); song.addEventListener('pause', show);
    song.addEventListener('timeupdate', mark); song.addEventListener('seeked', mark);
    btn.onclick = function () { touched = 0; if (song.paused) play(song); else song.pause(); };
    seek.oninput = function () { song.currentTime = +seek.value; };
    var picks = VERSIONS.map(function (v) {
      var full = v[4] !== undefined, b = $(full ? 'song-versions' : 'song-more').appendChild(el('button')); b.type = 'button';
      if (full) b.textContent = v[1];
      else { b.append(icon('ic-play'), el('span', '', v[1]), el('small', '', v[2]), el('u', '', clock(v[3]))); }
      b.setAttribute('aria-pressed', v === ver);
      b.onclick = function () {
        touched = 0;
        if (v === ver) { if (song.paused) play(song); return; }
        /* the full recordings share one timeline, so those carry on from the same spot */
        var t = full && ver[4] !== undefined ? Math.max(0, song.currentTime - ver[4] + v[4]) : 0;
        ver = v; picks.forEach(function (o) { o.setAttribute('aria-pressed', o === b); });
        $('song-what').textContent = full ? v[2] : v[1] + '. ' + v[2]; $('song-end').textContent = clock(v[3]);
        seek.max = Math.floor(v[3]); seek.value = t; $('song-now').textContent = clock(t);
        $('song-words').hidden = $('song-key').hidden = !full;
        song.src = BASE + v[0];
        song.addEventListener('loadedmetadata', function () { if (ver === v && t) song.currentTime = t; }, { once: true });
        play(song);
      };
      return b;
    });
    var inner = document.querySelector('#p-song .panel-inner');
    ['wheel', 'touchmove'].forEach(function (e) { inner.addEventListener(e, function () { touched = Date.now(); }, { passive: true }); });
    var box = $('song-words');
    var load = function () {
      need(BASE + 'data.js?v=2').then(function () {
        box.replaceChildren(); lines = [];
        TJ_KEEP.song.forEach(function (st) {
          var s = box.appendChild(el('section'));
          if (st.h) s.appendChild(el('h4', '', st.h));
          st.l.forEach(function (l) {
            var b = s.appendChild(el('button')); b.type = 'button';
            b.append(el('s', '', l[0]), el('span', '', l[1]));
            b.onclick = function () { touched = 0; song.currentTime = l[2] + ver[4]; play(song); };
            lines.push({ t: l[2], b: b });
          });
        });
      }, function () { oops(box, load); });
    };
    load();
  };

  if (INLINE) { /* the wall wakes up when someone scrolls near it */
    new IntersectionObserver(function (e, o) { if (e.some(function (x) { return x.isIntersecting; })) { o.disconnect(); open['p-wall'](); } }, { rootMargin: '600px' }).observe($('p-wall'));
    return;
  }

  /* ---- The Program: tap to zoom where you tapped ---- */
  $('program-page').onclick = function (e) {
    var box = this, pic = box.firstElementChild, r = pic.getBoundingClientRect();
    var fx = e.detail ? (e.clientX - r.left) / r.width : 0, fy = e.detail ? (e.clientY - r.top) / r.height : 0;
    var big = box.classList.toggle('big');
    box.setAttribute('aria-label', big ? 'Zoom out of the program' : 'Zoom in on the program');
    box.scrollTo(pic.offsetWidth * fx - box.clientWidth / 2, pic.offsetHeight * fy - box.clientHeight / 2);
  };

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-panel],[data-go]'), id = b && (b.dataset.panel || b.dataset.go);
    if (open[id]) open[id]();
  });
  ['p-film', 'p-wall', 'p-song'].forEach(function (id) { $(id).addEventListener('close', quiet); });
})();
