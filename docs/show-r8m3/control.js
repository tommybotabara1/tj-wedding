/* Control page: holds the show state and drives the screen window + preview. */
(function () {
  const S = window.TJShow, CUES = S.CUES;
  const $ = id => document.getElementById(id);
  const pv = $('pv');
  let screenWin = null, lastHello = 0;
  let state = { i: 0, step: 0, black: false, mono: false };
  // stateAt = when this state was chosen (a click here, on another control page, or on the
  // screen's keyboard). With two control pages open, the newest choice wins everywhere, and
  // the older page follows it instead of sending its own slide back every 2 s.
  let stateAt = 0;
  try { const s = JSON.parse(localStorage.getItem('tj-show-state') || 'null'); if (s) state = S.clamp(s); stateAt = +localStorage.getItem('tj-show-at') || 0; } catch (e) {}
  function save() { try { localStorage.setItem('tj-show-state', JSON.stringify(state)); localStorage.setItem('tj-show-at', String(stateAt)); } catch (e) {} }
  const files = {}; // cue id -> File
  let vs = null;    // last video status from the screen

  // ---- cue list -------------------------------------------------------------
  const ROWNAMES = { Pre: 'Before the program', '1': '1 Welcome', '2': '2 Entourage', '3': '3 Opening prayer', '4': '4 TJ Love Story',
    '5': '5 Grand entrance', '6': '6 First dance', '7': '7 The Journey', '8': '8 EL YOU', '9': '9 Father & daughter', '10': '10 Mother & son',
    '11': '11 Prayer before dinner', '12': '12 Dinner', '13': '13 Flute & Defying Gravity', '14': '14 Toast', '15': '15 Song for the newlyweds',
    '16': '16 Traditions', '17': '17 A song for forever', '18': '18 Speeches', '19': '19 Messages from afar', '20': '20 Botabara cousins',
    '22': '22 Same-day edit', '23': '23 Family messages', '24': '24 Thank-yous & winners', '25': '25 Thank-you, closing prayer & surprise',
    '26': '26 Grand After Party', '27': '27 Party', '28': '28 Closing' };
  const list = $('list');
  let lastGrp = null;
  const btns = CUES.map((c, i) => {
    const g = c.row.match(/^(Pre|\d+)/)[1];
    if (g !== lastGrp) { lastGrp = g; const h = document.createElement('div'); h.className = 'grp'; h.textContent = ROWNAMES[g] || ('Item ' + g); list.appendChild(h); }
    const b = document.createElement('button'); b.className = 'cue';
    b.innerHTML = '<span class="n">' + c.sn + '</span><span class="l"></span><span class="k"></span>';
    b.querySelector('.l').textContent = c.label;
    b.querySelector('.k').textContent = c.kind === 'video' ? 'video' : c.kind === 'lyrics' ? 'lyrics' : c.kind === 'photowall' ? 'web' : '';
    b.addEventListener('click', () => go({ i, step: 0, black: false, mono: false }));
    list.appendChild(b);
    return b;
  });

  // ---- send / receive ----------------------------------------------------------
  function send(msg, opts) { S.post([screenWin, pv.contentWindow], msg, opts); }
  function go(st) {
    state = S.clamp(st);
    stateAt = Math.max(Date.now(), stateAt + 1);
    save();
    send({ type: 'state', state, at: stateAt });
    paint();
  }
  S.on((msg, source) => {
    if (msg.type === 'state' && !msg.preview) {
      // another control page moved the show: follow it
      if ((msg.at || 0) <= stateAt) return;
      state = S.clamp(msg.state); stateAt = msg.at; save();
      S.post([pv.contentWindow], { type: 'state', state, at: stateAt }, { noBC: true });
      paint();
    } else if (msg.type === 'hello' && !msg.preview) {
      lastHello = Date.now();
      send({ type: 'state', state, at: stateAt });
      Object.keys(files).forEach(id => S.post([screenWin], { type: 'file', id, file: files[id] }, { noBC: !screenWin }));
      conn();
    } else if (msg.type === 'hello' && msg.preview) {
      S.post([pv.contentWindow], { type: 'state', state, at: stateAt }, { noBC: true });
      Object.keys(files).forEach(id => S.post([pv.contentWindow], { type: 'file', id, file: files[id] }, { noBC: true }));
    } else if (msg.type === 'vstatus') {
      vs = msg; lastHello = Date.now(); paintVideo(); conn();
    } else if (msg.type === 'screen-nav') {
      lastHello = Date.now();
      if ((msg.at || Date.now()) < stateAt) return;
      state = S.clamp(msg.state); stateAt = msg.at || Date.now(); save();
      S.post([pv.contentWindow], { type: 'state', state, at: stateAt }, { noBC: true });
      paint();
    }
  });
  function conn() {
    const open = (screenWin && !screenWin.closed) || Date.now() - lastHello < 4000;
    $('conn').classList.toggle('ok', open);
    $('connText').textContent = open ? 'Screen connected' : 'Screen not open';
  }
  setInterval(() => { send({ type: 'ping' }); conn(); }, 2000);

  $('open').addEventListener('click', () => {
    screenWin = window.open('screen.html', 'tj-led-wall', 'popup,width=1280,height=720');
    setTimeout(conn, 500);
  });

  // ---- painting ---------------------------------------------------------------
  let paint = function () {
    const c = CUES[state.i], n = S.next(state);
    btns.forEach((b, i) => { b.classList.toggle('live', i === state.i); b.classList.toggle('next', i === n.i && n.i !== state.i); });
    btns[state.i].scrollIntoView({ block: 'nearest' });
    const stepTxt = c.kind === 'lyrics' ? (state.step === 0 ? ' · title' : ' · slide ' + state.step + ' of ' + (S.steps(state.i) - 1)) : '';
    $('now').textContent = (state.black ? '[BLACK] ' : state.mono ? '[MONOGRAM] ' : '') + c.sn + ' · ' + c.label + stepTxt;
    const nc = CUES[n.i];
    $('nxt').textContent = n.i === state.i && n.step === state.step ? 'End of show' : (n.i === state.i ? 'Next lyrics slide' : nc.sn + ' · ' + nc.label);
    $('black').classList.toggle('on', !!state.black);
    $('mono').classList.toggle('on', !!state.mono);
    $('vid').hidden = c.kind !== 'video';
    $('vfname').textContent = files[c.id] ? files[c.id].name : '';
    if (c.kind !== 'video') vs = null;
    paintVideo();
    const lc = $('lyrc'); lc.hidden = c.kind !== 'lyrics';
    if (c.kind === 'lyrics') {
      const box = $('lyr'); box.innerHTML = '';
      const st = S.stanzas(c.lyrics); const parts = ['[Title] ' + c.song].concat(st.length ? st : ['[No lyrics yet]']);
      parts.forEach((t, k) => { const b = document.createElement('button'); b.textContent = pretty(t); if (k === state.step) b.classList.add('on'); b.addEventListener('click', () => go(Object.assign({}, state, { step: k, black: false, mono: false }))); box.appendChild(b); });
    }
  }
  // stanza button text: "# Verse 1" label first, singer tags (J:/T:/B:) shown as names
  function pretty(t) {
    const who = { J: 'Jeyan', T: 'Tommy', B: 'Both' };
    let label = '';
    const lines = t.split(/\n/).filter(l => { const m = l.match(/^\s*#\s*(.*)$/); if (m) { label = m[1]; return false; } return true; })
      .map(l => l.replace(/^\s*([JTB]):\s*/, (x, k) => '(' + who[k] + ') '));
    return (label ? label.toUpperCase() + '\n' : '') + lines.join('\n');
  }
  function fmt(t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }
  function paintVideo() {
    const c = CUES[state.i];
    if (c.kind !== 'video') return;
    if (!vs || vs.id !== c.id) { $('vtime').textContent = '–'; $('vstate').textContent = screenWin ? 'loading…' : 'open the screen window'; $('vbar').style.width = '0'; return; }
    $('vtime').textContent = fmt(vs.t) + ' / ' + fmt(vs.d);
    $('vstate').textContent = vs.err ? 'no file yet (placeholder showing)' : vs.ended ? 'ended – press Next' : vs.paused ? 'paused' : 'playing';
    $('vbar').style.width = vs.d ? (100 * vs.t / vs.d) + '%' : '0';
  }

  // ---- controls ---------------------------------------------------------------
  $('next').addEventListener('click', () => go(S.next(state)));
  $('prev').addEventListener('click', () => go(S.prev(state)));
  $('black').addEventListener('click', () => go(Object.assign({}, state, { black: !state.black })));
  $('mono').addEventListener('click', () => go(Object.assign({}, state, { mono: !state.mono })));
  function vcmd(cmd, extra) { send(Object.assign({ type: 'video', cmd }, extra || {})); }
  $('vplay').addEventListener('click', () => vcmd(vs && !vs.paused ? 'pause' : 'play'));
  $('vrestart').addEventListener('click', () => vcmd('restart'));
  $('vback').addEventListener('click', () => vcmd('seek', { t: (vs ? vs.t : 0) - 10 }));
  $('vfwd').addEventListener('click', () => vcmd('seek', { t: (vs ? vs.t : 0) + 10 }));
  $('vvol').addEventListener('input', e => vcmd('volume', { v: +e.target.value }));
  $('vload').addEventListener('click', () => $('vfile').click());
  $('vfile').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const id = CUES[state.i].id; files[id] = f;
    S.post([screenWin, pv.contentWindow], { type: 'file', id, file: f }, { noBC: true });
    paint(); e.target.value = '';
  });
  addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); go(S.next(state)); }
    else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); go(S.prev(state)); }
    else if (e.key === 'b' || e.key === 'B' || e.key === '.') go(Object.assign({}, state, { black: !state.black }));
    else if (e.key === 'm' || e.key === 'M') go(Object.assign({}, state, { mono: !state.mono }));
    else if (e.key === 'v' || e.key === 'V') vcmd(vs && !vs.paused ? 'pause' : 'play');
  });
  setInterval(() => { const d = new Date(); $('clock').textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }, 1000);

  // ---- music (Dec 15, 2026) -------------------------------------------------------
  // Cues with a `music` list play their songs from THIS page (the booth laptop), out through
  // the laptop's audio into the sound system. Music keeps playing across cue changes until the
  // operator pauses or fades it, so the dinner playlist can run under the photo wall and the
  // next cue. Song files live in media/music/ (offline pack only) or are loaded by hand.
  const au = new Audio(); au.preload = 'auto';
  let mList = null, mIdx = -1, mSel = 0, mVol = 0.8, fadeT = null, mErr = false;
  const songURL = {}; // file path -> object URL of a song loaded by hand
  function srcOf(song) { return songURL[song.f] || song.f; }
  function playSong(list, k) {
    clearInterval(fadeT); fadeT = null;
    mList = list; mIdx = k; mErr = false; au.volume = mVol;
    au.src = srcOf(list[k]); au.currentTime = 0;
    au.play().catch(() => {}); paintMusic();
  }
  au.addEventListener('ended', () => { if (mList && mIdx + 1 < mList.length) playSong(mList, mIdx + 1); else paintMusic(); });
  au.addEventListener('error', () => { mErr = true; au.pause(); paintMusic(); });
  au.addEventListener('timeupdate', () => {
    $('mtime').textContent = au.duration ? fmt(au.currentTime) + ' / ' + fmt(au.duration) : '';
    $('mbar').style.width = au.duration ? (100 * au.currentTime / au.duration) + '%' : '0';
  });
  ['play', 'pause'].forEach(ev => au.addEventListener(ev, paintMusic));
  function paintMusic() {
    const c = CUES[state.i], list = c.music;
    const playing = mList && !au.paused && !mErr;
    $('mus').hidden = !list && !playing;
    $('mnow').textContent = mErr ? 'File missing: ' + mList[mIdx].t + ' (select it, then Load song file)' : mList && mIdx >= 0 ? (au.paused ? 'Paused: ' : 'Playing: ') + mList[mIdx].t : 'Nothing playing';
    const box = $('msongs'); box.innerHTML = '';
    (list || []).forEach((song, k) => {
      const b = document.createElement('button');
      b.textContent = (k + 1) + '. ' + song.t + (songURL[song.f] ? '  (loaded)' : '');
      if (mList === list && k === mIdx) b.classList.add('on');
      if (k === mSel) b.style.outline = '1px dashed var(--line)';
      b.addEventListener('click', () => { mSel = k; playSong(list, k); });
      box.appendChild(b);
    });
  }
  $('mplay').addEventListener('click', () => {
    const list = CUES[state.i].music;
    if (au.paused && mList && au.src && (!list || mList === list)) { clearInterval(fadeT); fadeT = null; au.volume = mVol; au.play().catch(() => {}); }
    else if (au.paused && list) playSong(list, Math.min(mSel, list.length - 1));
    else au.pause();
  });
  $('mnext').addEventListener('click', () => { if (mList && mIdx + 1 < mList.length) playSong(mList, mIdx + 1); });
  $('mfade').addEventListener('click', () => {
    if (au.paused) return; clearInterval(fadeT);
    const v0 = au.volume, t0 = Date.now();
    fadeT = setInterval(() => { const k = Math.min(1, (Date.now() - t0) / 3000); au.volume = v0 * (1 - k); if (k >= 1) { clearInterval(fadeT); fadeT = null; au.pause(); au.volume = mVol; } }, 50);
  });
  $('mvol').addEventListener('input', e => { mVol = +e.target.value; if (!fadeT) au.volume = mVol; });
  $('mload').addEventListener('click', () => { if (CUES[state.i].music) $('mfile').click(); });
  $('mfile').addEventListener('change', e => {
    const f = e.target.files[0], list = CUES[state.i].music; if (!f || !list) return;
    const song = list[Math.min(mSel, list.length - 1)];
    if (songURL[song.f]) URL.revokeObjectURL(songURL[song.f]);
    songURL[song.f] = URL.createObjectURL(f); e.target.value = ''; paintMusic();
  });
  const paint0 = paint; paint = function () { paint0(); mSel = 0; paintMusic(); };

  pv.addEventListener('load', () => S.post([pv.contentWindow], { type: 'state', state, at: stateAt }, { noBC: true }));
  paint();
})();
