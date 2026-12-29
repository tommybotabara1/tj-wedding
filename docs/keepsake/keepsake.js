/* The keepsake sections on the home page: Our Films, The Big Screen, EL YOU, The Program.
 * The home page's own script opens and closes the panels; this fills them. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var BASE = 'keepsake/';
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
      v.src = name === 'save-the-date' ? 'video/save-the-date.mp4' : BASE + 'media/' + name + '.mp4';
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
    $('wall-slide').replaceChildren(draw(slides[at])); $('wall-slide').scrollTop = 0;
    $('wall-count').textContent = (at + 1) + ' of ' + slides.length;
    $('wall-bar').style.width = (at + 1) / slides.length * 100 + '%';
    $('wall-prev').disabled = at === 0; $('wall-next').disabled = at === slides.length - 1;
  }
  function play(m) { var p = m.play(); if (p) p.catch(function () {}); }
  open['p-wall'] = function () {
    if (!bed) {
      bed = own(new Audio(BASE + 'media/el-you-instrumental.m4a')); bed.loop = true; bed.volume = 0.6;
      var btn = $('wall-music'), show = function () { btn.setAttribute('aria-pressed', !bed.paused); setIcon(btn, bed.paused ? 'ic-playbtn' : 'ic-pausebtn'); };
      bed.addEventListener('play', show); bed.addEventListener('pause', show);
      btn.onclick = function () { if (bed.paused) play(bed); else bed.pause(); };
      $('wall-prev').onclick = function () { go(at - 1); };
      $('wall-next').onclick = function () { go(at + 1); };
      document.addEventListener('keydown', function (e) { /* on the document: focus leaves the arrow that switches off at either end */
        if (!$('p-wall').open || e.target.tagName === 'VIDEO') return;
        if (e.key === 'ArrowRight') go(at + 1); else if (e.key === 'ArrowLeft') go(at - 1);
      });
      var x = null, y = 0, sl = $('wall-slide');
      sl.addEventListener('touchstart', function (e) { x = e.touches.length === 1 && e.target.tagName !== 'VIDEO' ? e.touches[0].clientX : null; y = e.touches[0].clientY; }, { passive: true });
      sl.addEventListener('touchend', function (e) {
        if (x === null) return;
        var dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y; x = null;
        if (Math.abs(dx) > 45 && Math.abs(dx) > 1.5 * Math.abs(dy)) go(at + (dx < 0 ? 1 : -1));
      }, { passive: true });
      /* note whether a film interrupted the instrumental (capture: before own() pauses it) */
      sl.addEventListener('play', function (e) { if (e.target.bedWas === undefined) e.target.bedWas = !bed.paused; }, true);
    }
    if (musicOn()) play(bed);
    var load = function () {
      Promise.all([need(BASE + 'data.js?v=1'), need('live/logo.js')]).then(function () { slides = TJ_KEEP.slides; go(at); }, function () { oops($('wall-slide'), load); });
    };
    load();
  };

  /* ---- EL YOU: the song, with the words following it ---- */
  var song = null, lines = [], now = -1, touched = 0;
  function mark() {
    var t = song.currentTime, n = -1;
    lines.forEach(function (l, i) { if (l.t <= t + 0.15) n = i; });
    $('song-seek').value = t; $('song-now').textContent = clock(t);
    $('song-seek').setAttribute('aria-valuetext', clock(t));
    if (n === now) return;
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
    var btn = $('song-play'), seek = $('song-seek'), picks = document.querySelectorAll('#p-song [data-song]');
    song = own(new Audio()); song.preload = 'metadata'; song.src = BASE + 'media/el-you.m4a';
    var show = function () { btn.setAttribute('aria-label', song.paused ? 'Play EL YOU' : 'Pause EL YOU'); setIcon(btn, song.paused ? 'ic-playbtn' : 'ic-pausebtn'); };
    song.addEventListener('play', show); song.addEventListener('pause', show);
    song.addEventListener('timeupdate', mark); song.addEventListener('seeked', mark);
    btn.onclick = function () { touched = 0; if (song.paused) play(song); else song.pause(); };
    seek.oninput = function () { song.currentTime = +seek.value; };
    picks.forEach(function (p) {
      p.onclick = function () {
        if (p.getAttribute('aria-pressed') === 'true') return;
        picks.forEach(function (o) { o.setAttribute('aria-pressed', o === p); });
        /* both recordings share one timeline, so carry on from the same spot */
        var t = song.currentTime, on = !song.paused;
        song.src = BASE + 'media/' + p.dataset.song + '.m4a';
        song.addEventListener('loadedmetadata', function () { song.currentTime = t; }, { once: true });
        if (on) play(song);
      };
    });
    var inner = document.querySelector('#p-song .panel-inner');
    ['wheel', 'touchmove'].forEach(function (e) { inner.addEventListener(e, function () { touched = Date.now(); }, { passive: true }); });
    var box = $('song-words');
    var load = function () {
      need(BASE + 'data.js?v=1').then(function () {
        box.replaceChildren(); lines = [];
        TJ_KEEP.song.forEach(function (st) {
          var s = box.appendChild(el('section'));
          if (st.h) s.appendChild(el('h4', '', st.h));
          st.l.forEach(function (l) {
            var b = s.appendChild(el('button')); b.type = 'button';
            b.append(el('s', '', l[0]), el('span', '', l[1]));
            b.onclick = function () { touched = 0; song.currentTime = l[2]; play(song); };
            lines.push({ t: l[2], b: b });
          });
        });
      }, function () { oops(box, load); });
    };
    load();
  };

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
