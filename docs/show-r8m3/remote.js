/* Phone remote for the LED show (Dec 22, 2026). Talks to the booth laptop's
 * control page through the relay on the photo Worker (wss://upload.tomyjeyan.com/show/ws):
 * the laptop sends its show state, this page shows it and sends commands back.
 * The laptop stays in charge; this page only asks it to do what its own buttons do. */
(function () {
  const S = window.TJShow, CUES = S.CUES;
  const $ = (id) => document.getElementById(id);
  const PW = 'tj-show-phone-pw', NAME = 'tj-show-phone-name'; // not the laptop's key: a wrong password here must not switch the laptop's remote off
  const store = {
    get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} },
  };
  const relayURL = (() => {
    const q = new URLSearchParams(location.search).get('relay');
    const local = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    return q && local && /^wss?:\/\//.test(q) ? q : 'wss://upload.tomyjeyan.com/show/ws';
  })();
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (t) => { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };

  let pw = store.get(PW), name = store.get(NAME), gateMsg = '';
  let ws = null, open = false, tries = 0, retryT = 0;
  let laptops = 0, snap = null, snapGot = 0;     // snapGot: when this phone received snap (its own clock)
  const ui = { view: 'main', pick: null };
  let lastNav = 0, toastT = 0;

  function toast(msg) {
    const t = $('toast'); clearTimeout(toastT);
    t.textContent = msg; t.hidden = !msg;
    if (msg) toastT = setTimeout(() => toast(''), 4000);
  }

  /* ---------- connection ---------- */
  function connect() {
    clearTimeout(retryT);
    if (ws) { try { ws.onclose = null; ws.close(); } catch (e) {} ws = null; }
    open = false; laptops = 0;
    if (!pw || !name) return draw();
    let s;
    try { s = new WebSocket(relayURL); } catch (e) { return retry(); }
    ws = s;
    s.onopen = () => { tries = 0; s.send(JSON.stringify({ type: 'auth', password: pw, role: 'remote', name })); };
    s.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.type === 'presence') { open = true; laptops = m.laptops; draw(); }
      else if (m.type === 'state') { snap = m; snapGot = Date.now(); draw(); }
      else if (m.type === 'nolaptop') { laptops = 0; toast('The booth laptop isn\'t connected, so that didn\'t go through.'); draw(); }
    };
    s.onclose = (e) => {
      if (ws !== s) return;
      ws = null; open = false; laptops = 0;
      if (e.code === 4003) { pw = ''; store.del(PW); gateMsg = 'That password didn\'t work.'; return draw(); }
      draw(); retry();
    };
  }
  function retry() { retryT = setTimeout(connect, [1, 2, 5, 10][Math.min(tries++, 3)] * 1000); }
  setInterval(() => { if (ws && ws.readyState === 1) { try { ws.send('{"type":"ping"}'); } catch (e) {} } }, 25000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (!ws && pw && name) { tries = 0; connect(); }
    wake();
  });

  // Keep the phone awake while the remote is open.
  let lock = null;
  async function wake() { try { if (!document.hidden && navigator.wakeLock && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (e) { lock = null; } }

  function cmd(m) {
    if (!ws || ws.readyState !== 1 || !laptops) { toast('The booth laptop isn\'t connected, so that didn\'t go through.'); return; }
    ws.send(JSON.stringify(Object.assign({ type: 'cmd' }, m)));
  }

  /* ---------- what to show ---------- */
  const ready = () => open && laptops > 0;
  function stepText(st) {
    const c = CUES[st.i];
    if (!c || c.kind !== 'lyrics') return '';
    if (st.step === 0) return 'Song title';
    const n = S.steps(st.i) - 1, text = S.stanzas(c.lyrics)[st.step - 1] || '';
    const label = (text.match(/^\s*#\s*(.*)$/m) || [])[1] || '';
    const who = ({ J: 'Jeyan', T: 'Tommy', B: 'Both' })[((text.match(/^\s*([JTB]):/m) || [])[1])] || '';
    return 'Lyrics slide ' + st.step + ' of ' + n + (label ? ' · ' + label : '') + (who ? ' (' + who + ')' : '');
  }
  // Does this phone's cue list match the laptop's? (An offline copy on the laptop can be older or newer.)
  const same = () => !snap || !snap.cue || (CUES.length === snap.cue.n && CUES[snap.state.i] && CUES[snap.state.i].id === snap.cue.id);
  function nowCard(st) {
    const c = snap.cue ? { sn: snap.cue.sn, label: snap.cue.label } : CUES[st.i];
    const flags = (st.black ? '<span class="flag">BLACK</span>' : '') + (st.mono ? '<span class="flag">MONOGRAM</span>' : st.view ? '<span class="flag">' + (st.view === 'wall' ? 'PHOTO WALL' : 'LEADERBOARD') + '</span>' : '');
    const sub = same() ? stepText(st) : '';
    return '<div class="card live' + (ready() ? '' : ' stale') + '"><div class="label">' + (ready() ? '● On the LED now' : 'Last seen on the LED · ' + ago()) + '</div>' +
      '<div class="now">' + flags + '<span class="sn">' + esc(c.sn) + '</span>' + esc(c.label) + '</div>' + (sub ? '<div class="sub">' + esc(sub) + '</div>' : '') + '</div>';
  }
  function ago() {
    const s = Math.round((Date.now() - snapGot) / 1000);
    return s < 60 ? 'just now' : Math.round(s / 60) + ' min ago';
  }
  function nextCard(st) {
    if (!same()) return '<div class="warnbox" role="alert">The laptop is running a different version of the show. Reload this page. Next and Back still work; jumps still land on the right cue.</div>';
    const n = S.next(st), c = CUES[n.i];
    const txt = n.i === st.i && n.step === st.step ? 'End of show' : n.i === st.i ? 'Next lyrics slide (' + n.step + ' of ' + (S.steps(st.i) - 1) + ')' : '<span class="sn">' + esc(c.sn) + '</span>' + esc(c.label);
    return '<div class="card"><div class="label">Next</div><div class="nextc">' + txt + '</div></div>';
  }
  function buttonIcon(o) {
    if (o.do === 'show') return showIcon(o.arg === 'wall' ? 'photos' : 'board');
    if (o.do === 'song') return showIcon('play');
    if (o.do === 'music' && o.arg === 'next') return showIcon('skip');
    return showIcon(o.do === 'music' || o.do === 'video' ? o.arg : o.do);
  }
  const btn = (label, o) => '<button type="button" class="b ' + (o.kind || '') + '" data-do="' + o.do + '"' + (o.arg != null ? ' data-arg="' + esc(o.arg) + '"' : '') +
    (o.pressed != null ? ' aria-pressed="' + !!o.pressed + '"' : '') + (ready() ? '' : ' disabled') + '>' + buttonIcon(o) + esc(label) + '</button>';

  // Progress moves on between the laptop's 2 s updates.
  const live = (x) => x ? Math.min(x.d || Infinity, (x.t || 0) + (!x.paused && !x.ended && !x.err ? (Date.now() - snapGot) / 1000 : 0)) : 0;
  function volumeControl(media) {
    const id = media[0] + 'vol';
    return '<div class="level"><label for="' + id + '">Volume</label>' +
      '<input class="volume" type="range" min="0" max="1" step="0.05" disabled id="' + id +
      '" data-media="' + media + '" aria-label="' + media + ' volume"><output for="' + id + '"></output>' +
      '<button type="button" class="soundSwitch" disabled id="' + media[0] + 'mute" data-do="mute" data-arg="' + media + '"></button></div>';
  }
  function showLevel(slider) {
    const text = Math.round(slider.valueAsNumber * 100) + '%';
    slider.nextElementSibling.textContent = text;
    slider.setAttribute('aria-valuetext', text);
  }
  // Send live changes at most ten times per second, plus the final position.
  const lastLevel = new Map();
  function adjustLevel(slider, final) {
    const media = slider.dataset.media;
    showLevel(slider);
    if (slider.disabled || !ready()) return;
    const previous = lastLevel.get(media);
    if (!final && previous && performance.now() - previous.at < 100) return;
    if (final && previous?.slider === slider && previous.level === slider.valueAsNumber) return;
    lastLevel.set(media, {at:performance.now(), slider, level:slider.valueAsNumber});
    cmd({cmd:'volume', media, level:slider.valueAsNumber});
  }
  document.addEventListener('input', ({target}) => {
    if (target.matches('.volume')) adjustLevel(target, false);
  });
  document.addEventListener('change', ({target}) => {
    if (target.matches('.volume')) adjustLevel(target, true);
  });
  function timeline(media, track) {
    return '<input type="range" class="timeline" disabled min="0" max="1" step="0.1" value="0" id="' + media[0] + 'bar" aria-label="Seek in ' + media + '" data-media="' + media + '" data-track="' + esc(track) + '">';
  }
  function videoCard(st) {
    const c = same() ? CUES[st.i] : null; // lists differ: trust only what the laptop reports
    if (c ? c.kind !== 'video' : !snap.video) return '';
    const v = snap.video && (!c || snap.video.id === c.id) ? snap.video : null;
    const state = !v ? (snap.screen === false ? 'Screen window not open on the laptop' : 'Loading…') : v.err ? 'No video file (placeholder showing)' : v.ended ? 'Ended' : v.paused ? 'Paused' : 'Playing';
    return '<div class="card"><div class="label">Video on the LED</div>' + timeline('video', v?.id || '') + '<div class="time"><span>' + esc(state) + '</span><span id="vtime"></span></div>' +
      '<div class="row">' + btn(v && !v.paused && !v.ended ? 'Pause' : 'Play', { do: 'video', arg: v && !v.paused && !v.ended ? 'pause' : 'play' }) + btn('Restart', { do: 'video', arg: 'restart' }) + '</div>' +
      '<div class="row">' + btn('− 10 s', { do: 'video', arg: 'back' }) + btn('+ 10 s', { do: 'video', arg: 'fwd' }) + '</div>' +
      volumeControl('video') + '</div>';
  }
  // Songs that are started one at a time (EL YOU, the winners' sounds) get a button each.
  function songCard(st) {
    const c = same() ? CUES[st.i] : null, m = snap.music;
    if (!c || !c.music || !c.music.every((s) => s.manual)) return '';
    return '<div class="card"><div class="label">Songs for this slide</div><div class="songs">' + c.music.map((s, i) =>
      btn(s.t, { do: 'song', arg: c.id + ':' + i, pressed: m && !m.paused && !m.err && m.title === s.t })).join('') + '</div></div>';
  }
  // Every other song of the program, on every slide, in its own scrolling box (as on the laptop):
  // the slide's own songs first, unless they already have the big buttons above.
  const ALL = [];
  { const seen = new Set(window.TJ_BEDS.map((s) => s.f)); for (const c of CUES) (c.music || []).forEach((s, i) => { if (!seen.has(s.f)) { seen.add(s.f); ALL.push([c, i]); } }); }
  function songList(st) {
    const c = same() ? CUES[st.i] : null, m = snap.music, list = c && c.music || [];
    const own = new Set(list.map((s) => s.f)), big = list.length && list.every((s) => s.manual);
    const row = ([from, i]) => btn(from.music[i].t, { do: 'song', arg: from.id + ':' + i, pressed: m && !m.paused && !m.err && m.title === from.music[i].t });
    return '<div class="label">Songs</div><div class="allsongs" id="allsongs" tabindex="0" role="group" aria-label="All songs">' +
      (list.length && !big ? '<div class="label">This slide</div>' + list.map((s, i) => [c, i]).sort((a, b) => !!list[b[1]].manual - !!list[a[1]].manual).map(row).join('') : '') +
      '<div class="label">' + (list.length ? 'All other songs' : 'All songs') + '</div>' + ALL.filter(([from, i]) => !own.has(from.music[i].f)).map(row).join('') + '</div>';
  }
  // A redraw makes a new box: put it back where it was, and bring a newly started song into view.
  let boxCue = '', boxSong = '';
  function keepBox(top, cue) {
    const box = $('allsongs'); if (!box) return;
    const on = box.querySelector('[aria-pressed=true]'), song = on ? on.dataset.arg : '';
    box.scrollTop = cue === boxCue ? top : 0;
    if (on && cue === boxCue && song !== boxSong) {
      const b = box.getBoundingClientRect(), r = on.getBoundingClientRect();
      if (r.top < b.top || r.bottom > b.bottom) box.scrollTop += r.top - b.top - (b.height - r.height) / 2;
    }
    boxCue = cue; boxSong = song;
  }
  function musicCard(st) {
    const m = snap.music, list = same() ? CUES[st.i].music : null;
    const beds = '<div class="card"><div class="label">Soaring with TJ · Quick cues</div><div class="beds">' +
      window.TJ_BEDS.map((song, i) => {
        const [,title,duration] = song.t.split(' · ');
        return btn(title, {do:'quick',arg:i,pressed: m && !m.paused && !m.err && m.title === song.t})
          .replace('</button>', '<small>' + esc(duration) + '</small></button>');
      }).join('') + '</div>';
    if (!m && !list) return beds + '<div class="muted">Tap a cue to play it on the laptop.</div>' + volumeControl('music') + songList(st) + '</div>';
    const playing = m && !m.paused && !m.err;
    const line = m ? (m.err ? 'Song file missing on the laptop: ' + m.title : m.blocked ? 'The laptop\'s browser blocked the sound. Someone at the booth must click the show control page once, then press Play again.' : (m.paused ? 'Paused: ' : 'Playing: ') + m.title) : 'Nothing playing yet';
    return beds + '<div class="label">Music (from the laptop)</div><div>' + esc(line) + '</div>' +
      (m ? timeline('music', m.title) + '<div class="time"><span>Playback</span><span id="mtime"></span></div>' : '') +
      '<div class="row">' + btn(playing ? 'Pause' : 'Play', { do: 'music', arg: playing ? 'pause' : 'play' }) + btn('Next song', { do: 'music', arg: 'next' }) + btn('Fade out', { do: 'music', arg: 'fade' }) + '</div>' +
      volumeControl('music') + songList(st) + '</div>';
  }
  function status() {
    const ok = ready();
    const txt = ok ? 'Booth laptop connected' : open ? 'Booth laptop not connected' : 'Connecting…';
    return '<div class="top"><span class="pill' + (ok ? ' ok' : '') + '"><span class="dot"></span>' + txt + '</span><button type="button" class="link" data-do="out">' + esc(name) + ' · change</button></div>';
  }
  function warn() {
    if (ready()) return '';
    if (open) return '<div class="warnbox" role="alert">The booth laptop isn\'t connected. The show keeps running from the laptop, but your taps can\'t reach it right now. On the laptop, the Phone remote badge must be on.</div>';
    return '<div class="warnbox" role="alert">Can\'t reach the server. Check this phone\'s internet. Trying again…</div>';
  }

  /* ---------- drawing ---------- */
  function gate() {
    $('rest').innerHTML = '';
    $('app').innerHTML = '<form class="gate" id="gate"><h1>Show remote</h1><p class="muted">Drives the LED show on the booth laptop.</p>' +
      (gateMsg ? '<p class="err" role="alert">' + esc(gateMsg) + '</p>' : '') +
      (!pw ? '<label for="pw">Photo control password</label><input id="pw" type="password" autocomplete="current-password" autocapitalize="off" required>' : '') +
      (!name ? '<label for="nm">Your name</label><input id="nm" type="text" maxlength="30" autocomplete="given-name" required>' : '') +
      '<button class="b primary" type="submit">Continue</button></form>';
    const f = $('pw') || $('nm'); if (f) f.focus();
    $('gate').onsubmit = (e) => {
      e.preventDefault();
      if ($('pw') && $('pw').value.trim()) { pw = $('pw').value.trim(); store.set(PW, pw); }
      if ($('nm') && $('nm').value.trim()) { name = $('nm').value.trim(); store.set(NAME, name); }
      gateMsg = ''; tries = 0; connect();
    };
  }
  function listView(st) {
    let grp = null, html = '';
    CUES.forEach((c, i) => {
      const g = c.row.match(/^(Pre|\d+)/)[1];
      if (g !== grp) { grp = g; html += '<div class="grp">' + (g === 'Pre' ? 'Before the program' : 'Item ' + esc(g)) + '</div>'; }
      html += '<button type="button" class="cue' + (st && i === st.i ? ' on' : '') + (i === ui.pick ? ' pick' : '') + '" data-do="pick" data-arg="' + i + '"><span class="n">' + esc(c.sn) + '</span><span>' + esc(c.label) + '</span></button>';
    });
    const sheet = ui.pick == null ? '' : '<div class="sheet" role="dialog" aria-label="Confirm jump"><div class="label">Put this on the LED now?</div><div class="q"><span class="sn">' + esc(CUES[ui.pick].sn) + '</span>' + esc(CUES[ui.pick].label) + '</div>' +
      '<div class="row">' + btn('Go', { do: 'jump', arg: ui.pick, kind: 'primary' }) + btn('Cancel', { do: 'unpick' }).replace(' disabled', '') + '</div></div>';
    return status() + '<div class="listhead"><button type="button" class="b wide" data-do="view" data-arg="main">‹ Back to the remote</button></div><div class="list" id="cuelist">' + html + '</div>' + sheet;
  }
  /* ---------- voting (Dec 25, 2026) ----------
     The photo control page's own voting steps, as on the laptop: S54 and S54A only open voting,
     S56 closes it and reveals. It talks to the photo server itself, not through the laptop, with
     the password this phone already has. */
  let vf = null, vPart = '', vStatus = '', vSent = false;
  const VOTING = new URL('../photos/control/', location.href);
  function loadVoting() { vStatus = ''; vSent = false; vf.src = VOTING.href + '?show=' + vPart; sayVoting(); }
  function sayVoting() {
    $('votes').hidden = vStatus === 'ready';
    $('votes').textContent = vStatus === 'wrong' ? 'The voting didn\'t accept this password. Tap your name above to enter it again.' : 'Connecting to the voting… It needs internet.';
    if (vf) vf.hidden = vStatus !== 'ready';
  }
  function drawVoting(st) {
    const c = st && same() ? CUES[st.i] : null;
    const part = !pw || !name || !c || c.kind !== 'photowall' ? '' : c.vote || (c.id === 'winners' ? 'awards' : '');
    $('vote').hidden = !part || ui.view === 'list';
    if (part === vPart) return;
    vPart = part;
    if (vf) { vf.remove(); vf = null; }
    if (!part) return;
    $('votet').textContent = part === 'awards' ? 'Voting: close it and reveal the winners' : 'Voting: moments ' + part.replace('-', ' to ');
    vf = document.createElement('iframe');
    vf.title = 'Photo voting controls';
    loadVoting();
    $('vote').appendChild(vf);
  }
  addEventListener('message', (e) => {
    const m = vf && e.source === vf.contentWindow && e.data && e.data.tjVoting;
    if (!m) return;
    if (m.height) vf.style.height = m.height + 'px';
    if (!m.status) return;
    vStatus = m.status;
    if (vStatus === 'password' && !vSent) { vSent = true; vf.contentWindow.postMessage({ tjControlPassword: pw, tjName: name }, VOTING.origin); }
    sayVoting();
  });
  setInterval(() => { if (vf && !vStatus) loadVoting(); }, 15000);

  let drawn = '';
  function put(top, rest) { $('app').innerHTML = top; $('rest').innerHTML = rest || ''; }
  function draw() {
    drawVoting(snap && snap.state ? S.clamp(snap.state) : null);
    if (!pw || !name) { if (drawn !== 'gate:' + gateMsg) { drawn = 'gate:' + gateMsg; gate(); } return; }
    const st = snap && snap.state ? S.clamp(snap.state) : null;
    const sig = JSON.stringify([ui, open, laptops, snap && [snap.state, snap.video && [snap.video.id, snap.video.paused, snap.video.ended, snap.video.err], snap.music && [snap.music.title, snap.music.paused, snap.music.err, snap.music.blocked], snap.screen], name, ready() ? 0 : Math.floor((Date.now() - snapGot) / 60000)]);
    if (sig === drawn) return tick();
    drawn = sig;
    const scroll = $('cuelist') ? window.scrollY : null;
    if (ui.view === 'list') {
      put(listView(st));
      if (scroll != null) window.scrollTo(0, scroll);
      else { const on = document.querySelector('.cue.on'); if (on) on.scrollIntoView({ block: 'center' }); }
      return;
    }
    if (!st) {
      put(status() + warn() + (ready() ? '<div class="card"><div class="label">Waiting for the laptop</div><div class="muted">No show state yet.</div></div>' : ''));
      return;
    }
    const boxTop = $('allsongs') ? $('allsongs').scrollTop : 0;
    put(status() + warn() + nowCard(st) + videoCard(st) + nextCard(st) +
      '<div class="go"><button type="button" data-do="prev"' + (ready() ? '' : ' disabled') + '>' + showIcon('prev') + 'Back</button><button type="button" class="nx" data-do="next"' + (ready() ? '' : ' disabled') + '>Next' + showIcon('next') + '</button></div>' +
      '<div class="quick">' + btn('Black screen', { do: 'black', pressed: st.black }) + btn('Monogram', { do: 'mono', pressed: st.mono }) +
        btn('Photo wall', { do: 'show', arg: 'wall', pressed: st.view === 'wall' && !st.mono }) + btn('Leaderboard', { do: 'show', arg: 'lanterns', pressed: st.view === 'lanterns' && !st.mono }) + '</div>' + songCard(st),
      btn('Jump to a cue…', { do: 'view', arg: 'list', kind: 'wide' }).replace(' disabled', '') + musicCard(st));
    keepBox(boxTop, CUES[st.i].id);
    tick();
  }
  function displayTime(bar, duration) {
    const text = duration ? fmt(bar.valueAsNumber) + ' / ' + fmt(duration) : '';
    $(bar.id[0] + 'time').textContent = text;
    bar.setAttribute('aria-valuetext', text || 'Waiting for media');
  }
  function tick() {
    if (!snap) return;
    for (const media of ['music','video']) {
      const bar = $(media[0] + 'bar'), track = snap[media];
      const slider = $(media[0] + 'vol');
      if (slider) {
        const button = $(media[0] + 'mute');
        const muted = snap.levels?.[media + 'Muted'];
        button.disabled = !ready() || typeof muted !== 'boolean';
        paintMute(button, media, !!muted);
        const level = snap.levels?.[media] ?? track?.vol;
        slider.disabled = !ready() || !Number.isFinite(level);
        if (!slider.matches(':active') && Number.isFinite(level)) {
          slider.value = level;
          showLevel(slider);
        }
      }
      if (!bar || !track) continue;
      bar.disabled = !ready() || !track.d || !!track.err;
      if (bar.matches(':active') || bar.dataset.dragging) continue;
      bar.max = track.d || 1;
      bar.value = live(track);
      displayTime(bar, track.d);
    }
  }
  // Preview locally during a drag and send one command on release.
  document.addEventListener('input', ({target: bar}) => {
    if (!bar.matches('.timeline')) return;
    bar.dataset.dragging = '1';
    displayTime(bar, bar.max);
  });
  document.addEventListener('pointercancel', ({target: bar}) => {
    if (bar.matches('.timeline')) { delete bar.dataset.dragging; tick(); }
  });
  document.addEventListener('change', ({target: bar}) => {
    if (!bar.matches('.timeline')) return;
    delete bar.dataset.dragging;
    const {media, track} = bar.dataset;
    if (!bar.disabled && ready()) cmd({cmd:'seek', media, track, t:bar.valueAsNumber});
  });
  setInterval(draw, 1000);

  /* ---------- taps ---------- */
  const H = {
    next: () => { if (Date.now() - lastNav < 600) return; lastNav = Date.now(); cmd({ cmd: 'next' }); },
    prev: () => { if (Date.now() - lastNav < 600) return; lastNav = Date.now(); cmd({ cmd: 'prev' }); },
    black: () => cmd({ cmd: 'black' }),
    mono: () => cmd({ cmd: 'mono' }),
    show: (a) => cmd({ cmd: 'view', v: a }),
    song: (a) => { const [id, i] = a.split(':'); cmd({ cmd: 'song', index: +i, id }); },
    video: (a) => cmd({ cmd: 'video', v: a }),
    mute: media => cmd({cmd:'mute', media, muted:!snap.levels[media + 'Muted']}),
    quick: (a) => cmd({cmd:'quick', index:Number(a)}),
    music: (a) => cmd({ cmd: 'music', m: a }),
    view: (a) => { ui.view = a; ui.pick = null; window.scrollTo(0, 0); },
    pick: (a) => { ui.pick = +a; },
    unpick: () => { ui.pick = null; },
    jump: (a) => { cmd({ cmd: 'go', i: +a, step: 0, id: CUES[+a].id }); ui.pick = null; ui.view = 'main'; window.scrollTo(0, 0); },
    out: () => { if (!confirm('Change the name or password on this phone?')) return; name = ''; pw = ''; store.del(NAME); store.del(PW); connect(); },
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]');
    if (!b || b.disabled) return;
    const h = H[b.dataset.do];
    if (!h) return;
    h(b.dataset.arg);
    draw();
  });

  wake();
  connect();
  draw();
})();
