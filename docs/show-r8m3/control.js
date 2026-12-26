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
  let videoMuted = false;
  let pendingVideoSeek = null;
  let vs = null;    // last video status from the screen

  // ---- cue list -------------------------------------------------------------
  const ROWNAMES = { Pre: 'Before the program', '1': '1 Welcome', '2': '2 Entourage', '3': '3 Opening prayer', '4': '4 TJ Love Story',
    '5': '5 Grand entrance', '6': '6 First dance', '7': '7 The Journey', '8': '8 EL YOU', '9': '9 Father & daughter', '10': '10 Mother & son',
    '11': '11 Prayer before dinner', '12': '12 Dinner', '13': '13 Flute & Defying Gravity', '14': '14 Toast', '15': '15 Song for the newlyweds',
    '16': '16 Traditions', '17': '17 A song for forever', '18': '18 Speeches', '20': '20 Botabara cousins',
    '22': '22 Same-day edit', '23': '23 Family messages', '24': '24 Thank-yous & winners', '25': '25 Thank-you, closing prayer & surprise',
    '26': '26 Grand After Party', '27': '27 Party', '28': '28 Closing' };
  // Colour family, icon and word of each kind of slide in the cue list (colours: panels.css).
  const TYPES = { video: ['video', 'play', 'Video'], lyrics: ['lyrics', 'note', 'Lyrics'], photowall: ['photo', 'photos', 'Photos'], qr: ['photo', 'qr', 'QR'], standby: ['slide', 'mono', ''] };
  const list = $('list');
  let lastGrp = null;
  const btns = CUES.map((c, i) => {
    const g = c.row.match(/^(Pre|\d+)/)[1];
    if (g !== lastGrp) { lastGrp = g; const h = document.createElement('div'); h.className = 'grp'; h.textContent = ROWNAMES[g] || ('Item ' + g); list.appendChild(h); }
    const b = document.createElement('button'); b.className = 'cue';
    const [type, icon, word] = TYPES[c.kind] || ['slide', 'open', ''];
    b.dataset.t = type;
    b.innerHTML = '<span class="i">' + showIcon(icon) + '</span><span class="n">' + c.sn + '</span><span class="l"></span><span class="k">' +
      (c.music ? '<span class="m" title="Has music">' + showIcon('note') + '</span>' : '') + '<span class="w">' + word + '</span><span class="badge lv">LIVE</span><span class="badge nx">NEXT</span></span>';
    b.querySelector('.l').textContent = c.label;
    b.addEventListener('click', () => go({ i, step: 0, black: false, mono: false }));
    list.appendChild(b);
    return b;
  });

  // ---- live photo game (Dec 25, 2026) ---------------------------------------------
  // Photo cues run tomyjeyan.com/photos/screen inside the wall. It needs the guests' photo
  // password once per laptop; the offline copy carries it (window.TJ_PHOTO_KEY).
  let photoStatus = '';
  function photoPw() {
    try { return localStorage.getItem('tj-show-photo-pw') || window.TJ_PHOTO_KEY || localStorage.getItem('tj-photos-pw') || ''; } catch (e) { return window.TJ_PHOTO_KEY || ''; }
  }
  function sendPhotoPw() { const pw = photoPw(); if (pw) send({ type: 'photopw', pw }); }
  function paintPhotos() {
    const c = CUES[state.i];
    $('phc').hidden = c.kind !== 'photowall' && !state.view;
    $('phstate').textContent = photoStatus === 'ready' ? 'Live. The photo game is showing.' :
      photoStatus === 'password' ? 'Needs the guests\u2019 photo password (printed on the table cards).' : 'Connecting to the photo game\u2026 It needs internet.';
    $('phnote').textContent = state.view ? 'Press the lit button again to go back to ' + c.sn + '.' : c.note || '';
    $('phpw').hidden = photoStatus !== 'password';
  }
  $('phpw').addEventListener('click', () => {
    const p = prompt('Guests\u2019 photo password (printed on the table cards):', '');
    if (!p || !p.trim()) return;
    try { localStorage.setItem('tj-show-photo-pw', p.trim()); } catch (e) { window.TJ_PHOTO_KEY = p.trim(); }
    sendPhotoPw();
  });

  // ---- voting (Dec 25, 2026) -------------------------------------------------------
  // The photo control page's own voting steps run inside this page (photos/control/?show=...),
  // so the booth can open voting on S54 and S54A, and close it and reveal on S56. They need the
  // photo control password, once per laptop: the same one as the phone remote. It is sent only
  // to that page, and it is never part of the public files or the offline copy.
  const VPW = 'tj-show-vote-pw';
  const VOTING = new URL(location.protocol === 'file:' ? 'https://tomyjeyan.com/photos/control/' : '../photos/control/', location.href);
  let vf = null, vPart = '', vStatus = '', vTried = '';
  const votePw = () => { try { return localStorage.getItem(VPW) || localStorage.getItem('tj-show-remote-pw') || ''; } catch (e) { return ''; } };
  const voteText = { password: 'Enter the photo control password once on this laptop.', wrong: 'That password didn\u2019t work. Try again.', ready: '' };
  function sayVoting() {
    $('vtstate').textContent = vStatus in voteText ? voteText[vStatus] : 'Connecting to the voting\u2026 It needs internet.';
    $('vtstate').hidden = vStatus === 'ready';
    $('vtform').hidden = vStatus !== 'password' && vStatus !== 'wrong';
    if (vf) vf.hidden = vStatus !== 'ready';
  }
  function loadVoting() { vStatus = ''; vTried = ''; vf.src = VOTING.href + '?show=' + vPart; }
  function paintVoting() {
    const c = CUES[state.i], part = c.kind !== 'photowall' ? '' : c.vote || (c.id === 'winners' ? 'awards' : '');
    $('votec').hidden = !part;
    if (part === vPart) return;
    vPart = part;
    if (vf) { vf.remove(); vf = null; }
    if (!part) return;
    $('vttitle').textContent = part === 'awards' ? 'Voting: close it and reveal the winners' : 'Voting: moments ' + part.replace('-', ' to ');
    vf = document.createElement('iframe');
    vf.title = 'Photo voting controls'; vf.id = 'vtframe';
    loadVoting(); $('votec').appendChild(vf); sayVoting();
  }
  function sendVotePw(pw) { vTried = pw; vf.contentWindow.postMessage({ tjControlPassword: pw }, VOTING.origin); }
  addEventListener('message', e => {
    const m = vf && e.source === vf.contentWindow && e.data && e.data.tjVoting;
    if (!m) return;
    if (m.height) vf.style.height = m.height + 'px';
    if (m.key) press(m.key);
    if (m.done) { vf.blur(); window.focus(); } // Space and the clicker drive the show again
    if (m.status) {
      vStatus = m.status;
      const pw = votePw();
      if (vStatus === 'password' && pw && pw !== vTried) sendVotePw(pw); // each password goes over once, so a wrong one can't loop
      if (vStatus === 'wrong') { try { localStorage.removeItem(VPW); } catch (x) {} }
      if (vStatus === 'ready' && vTried) { try { localStorage.setItem(VPW, vTried); } catch (x) {} loadSongs(); }
      sayVoting();
    }
  });
  $('vtform').addEventListener('submit', e => {
    e.preventDefault();
    const pw = $('vtpw').value.trim();
    if (!pw || !vf) return;
    $('vtpw').value = ''; $('vtpw').blur();
    vStatus = ''; sayVoting(); sendVotePw(pw);
  });
  document.addEventListener('tj-panel-moved', e => { if (vf && e.detail === 'votec') loadVoting(); }); // an older browser reloads a moved frame
  setInterval(() => { if (vf && !vStatus) loadVoting(); }, 15000); // no internet when it opened: try again

  // ---- send / receive ----------------------------------------------------------
  function send(msg, opts) { S.post([screenWin, pv.contentWindow], msg, opts); }
  function go(st) {
    state = S.clamp(st);
    stateAt = Math.max(Date.now(), stateAt + 1);
    save();
    send(stateMsg());
    paint();
  }
  // The lyric line being sung goes along only while a song leads the lyrics (see followSong).
  function stateMsg(extra) {
    return Object.assign({ type: 'state', state, at: stateAt }, sung && { line: sung.step === state.step ? sung.line : -1 }, { videoMuted, videoVolume: +$('vvol').value }, extra);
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
      send(stateMsg());
      sendPhotoPw();
      Object.keys(files).forEach(id => S.post([screenWin], { type: 'file', id, file: files[id] }, { noBC: !screenWin }));
      conn();
    } else if (msg.type === 'photos') {
      if (msg.status === 'password') sendPhotoPw(); // the preview can load before this page listens, and miss it
      photoStatus = msg.status; paintPhotos();
    } else if (msg.type === 'hello' && msg.preview) {
      sendPhotoPw();
      S.post([pv.contentWindow], stateMsg(), { noBC: true });
      Object.keys(files).forEach(id => S.post([pv.contentWindow], { type: 'file', id, file: files[id] }, { noBC: true }));
    } else if (msg.type === 'vstatus') {
      const running = v => !!v && !v.paused && !v.ended && !v.err;
      const started = running(msg) && msg.id === CUES[state.i].id && !(running(vs) && vs.id === msg.id);
      vs = msg; lastHello = Date.now(); paintVideo(); conn();
      if (started) fadeMusic(500); // a video took the wall: pause the music (Play resumes it)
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
    screenWin = window.open('screen.html?v=20261226avp', 'tj-led-wall', 'popup,width=1280,height=720');
    setTimeout(conn, 500);
  });

  // ---- painting ---------------------------------------------------------------
  function showCue() { // the live cue in view, and the next one too when both fit
    btns[S.next(state).i].scrollIntoView({ block: 'nearest' });
    btns[state.i].scrollIntoView({ block: 'nearest' });
  }
  new ResizeObserver(showCue).observe(list); // the list changes size when panels move or show
  let paint = function () {
    const c = CUES[state.i], n = S.next(state);
    btns.forEach((b, i) => { b.classList.toggle('live', i === state.i); b.classList.toggle('next', i === n.i && n.i !== state.i); });
    showCue();
    const stepTxt = c.kind === 'lyrics' ? (state.step === 0 ? ' · title' : ' · slide ' + state.step + ' of ' + (S.steps(state.i) - 1)) : '';
    $('now').textContent = (state.black ? '[BLACK] ' : state.mono ? '[MONOGRAM] ' : state.view === 'wall' ? '[PHOTO WALL] ' : state.view ? '[LEADERBOARD] ' : '') + c.sn + ' · ' + c.label + stepTxt;
    const nc = CUES[n.i];
    $('nxt').textContent = n.i === state.i && n.step === state.step ? 'End of show' : (n.i === state.i ? 'Next lyrics slide' : nc.sn + ' · ' + nc.label);
    for (const id of ['black', 'mono']) { $(id).classList.toggle('on', !!state[id]); $(id).setAttribute('aria-pressed', !!state[id]); }
    for (const [id, v] of [['jwall', 'wall'], ['jboard', 'lanterns']]) {
      const on = state.view === v && !state.mono;
      $(id).classList.toggle('on', on); $(id).setAttribute('aria-pressed', on);
    }
    $('vid').hidden = c.kind !== 'video';
    $('vfname').textContent = files[c.id] ? files[c.id].name : '';
    if (c.kind !== 'video') vs = null;
    paintVideo(); paintPhotos(); paintVoting();
    const lc = $('lyrc'); lc.hidden = c.kind !== 'lyrics';
    if (c.kind === 'lyrics') {
      const box = $('lyr'); box.innerHTML = '';
      const st = S.stanzas(c.lyrics); const parts = ['[Title] ' + c.song].concat(st.length ? st : ['[No lyrics yet]']);
      parts.forEach((t, k) => { const b = document.createElement('button'); b.textContent = pretty(t); if (k === state.step) b.classList.add('on'); b.addEventListener('click', () => go(Object.assign({}, state, { step: k, black: false, mono: false, view: '' }))); box.appendChild(b); });
      const on = box.children[state.step]; if (on) box.scrollTop = on.offsetTop - box.children[0].offsetTop - 30; // keep the live slide in view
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
  for (const [id, icon] of Object.entries({
    open:'open', moveButton:'move', prev:'prev', black:'black', mono:'mono', jwall:'photos', jboard:'board', vrestart:'restart',
    vback:'back', vfwd:'fwd', vload:'file'
  })) $(id).insertAdjacentHTML('afterbegin', showIcon(icon));
  $('next').insertAdjacentHTML('beforeend', showIcon('next'));
  const videoBar = $('vbar');
  function paintVideo() {
    const c = CUES[state.i];
    if (c.kind !== 'video') return;
    const isPlaying = vs && vs.id === c.id && !vs.paused && !vs.ended && !vs.err;
    const action = isPlaying ? 'pause' : 'play';
    if ($('vplay').dataset.action !== action) {
      $('vplay').dataset.action = action;
      $('vplay').innerHTML = showIcon(action) + (isPlaying ? 'Pause (V)' : 'Play (V)');
    }
    if (!vs || vs.id !== c.id) { $('vtime').textContent = '–'; $('vstate').textContent = screenWin ? 'loading…' : 'open the screen window'; videoBar.disabled = true; videoBar.value = 0; videoBar.removeAttribute('aria-valuetext'); return; }
    $('vtime').textContent = fmt(vs.t) + ' / ' + fmt(vs.d);
    $('vstate').textContent = vs.err ? (CUES[state.i].monogramIfMissing ? 'no film loaded (monogram showing)' : 'no file yet (placeholder showing)') : vs.ended ? 'ended – press Next' : vs.paused ? 'paused' : 'playing';
    videoBar.disabled = !vs.d || vs.err;
    videoBar.max = vs.d || 1;
    if (!videoBar.matches(':active')) videoBar.value = vs.t;
    videoBar.setAttribute('aria-valuetext', $('vtime').textContent);
  }

  // ---- controls ---------------------------------------------------------------
  $('next').addEventListener('click', () => go(S.next(state)));
  $('prev').addEventListener('click', () => go(S.prev(state)));
  $('black').addEventListener('click', () => go(Object.assign({}, state, { black: !state.black })));
  $('mono').addEventListener('click', () => go(Object.assign({}, state, { mono: !state.mono })));
  $('jwall').addEventListener('click', () => go(S.view(state, 'wall')));
  $('jboard').addEventListener('click', () => go(S.view(state, 'lanterns')));
  function vcmd(cmd, extra) { send(Object.assign({ type: 'video', cmd }, extra || {})); }
  videoBar.addEventListener('input', () => {
    if (videoBar.disabled || !vs || vs.id !== CUES[state.i].id) return;
    const t = videoBar.valueAsNumber;
    $('vtime').textContent = fmt(t) + ' / ' + fmt(vs.d);
    vcmd('seek', { t });
  });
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
    if (e.target.tagName === 'INPUT' || document.querySelector('#guide[open]')) return;
    if (['guideButton', 'runButton', 'mmute', 'vmute'].includes(e.target.id) && [' ', 'Enter'].includes(e.key)) return;
    if (press(e.key)) e.preventDefault();
  });
  // Also used for keys and clicker presses that land in the voting panel.
  function press(key) {
    const k = key.toLowerCase();
    if (['arrowright', 'pagedown', ' ', 'enter'].includes(k)) { go(S.next(state)); return true; }
    if (['arrowleft', 'pageup'].includes(k)) { go(S.prev(state)); return true; }
    if (k === 'b' || k === '.') go(Object.assign({}, state, { black: !state.black }));
    else if (k === 'm') go(Object.assign({}, state, { mono: !state.mono }));
    else if (k === 'p') go(S.view(state, 'wall'));
    else if (k === 'l') go(S.view(state, 'lanterns'));
    else if (k === 'v') vcmd(vs && !vs.paused ? 'pause' : 'play');
    return false;
  }
  setInterval(() => { const d = new Date(); $('clock').textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }, 1000);

  // ---- music (Dec 15, 2026) -------------------------------------------------------
  // Cues with a `music` list play their songs from THIS page (the booth laptop), out through
  // the laptop's audio into the sound system. Music keeps playing across cue changes until the
  // operator pauses or fades it, so the dinner playlist can run under the photo wall and the
  // next cue. Song files live in media/music/ (offline pack only) or arrive decrypted (see loadSongs).
  const au = new Audio(); au.preload = 'auto';
  function setMute(media, muted) {
    if (media === 'music') au.muted = muted;
    else {
      videoMuted = muted;
      vcmd('mute', { muted });
    }
    paintMute($(media[0] + 'mute'), media, muted);
    rsend(true);
  }
  for (const media of ['music', 'video']) {
    const button = $(media[0] + 'mute');
    paintMute(button, media, false);
    button.onclick = () => setMute(media, media === 'music' ? !au.muted : !videoMuted);
  }
  let mPick = ''; // the cue on which the operator chose the current song, so Play resumes it there
  let mList = null, mIdx = -1, mSel = 0, mVol = 0.8, fadeT = null, mErr = false;
  const songURL = {}; // file path -> object URL of a decrypted song
  const quickPaths = new Set(window.TJ_BEDS.map(song => song.f));
  function srcOf(song) {
    return songURL[song.f] || (quickPaths.has(song.f) ? song.f.replace('media/music/', 'media/soaring/') : song.f);
  }
  function startAudio() {
    mBlocked = false;
    const source = au.src;
    au.play().catch(error => {
      if (error.name === 'NotAllowedError' && au.src === source && au.paused) {
        mBlocked = true;
        rsend(true);
      }
    });
  }
  function playSong(list, k) {
    clearInterval(fadeT); fadeT = null;
    mList = list; mIdx = k; mErr = false; au.volume = mVol;
    au.loop = !!list[k].loop; au.src = srcOf(list[k]); au.currentTime = 0;
    startAudio(); paintMusic();
  }
  au.addEventListener('ended', () => { if (mList && !mList[mIdx].manual && mIdx + 1 < mList.length && !mList[mIdx + 1].manual) playSong(mList, mIdx + 1); else paintMusic(); });
  au.addEventListener('error', () => { mErr = true; au.pause(); paintMusic(); });
  $('runButton').onclick = () => $('runGuide').showModal();
  $('runGuide').addEventListener('keydown', e => e.stopPropagation());
  const seekMusic = $('mbar');
  function syncMusicTime() {
    const duration = Number.isFinite(au.duration) && !au.error ? au.duration : 0;
    seekMusic.disabled = !duration;
    seekMusic.max = duration || 1;
    seekMusic.value = duration ? au.currentTime : 0;
    const time = duration ? fmt(au.currentTime) + ' / ' + fmt(duration) : '';
    $('mtime').textContent = time;
    seekMusic.setAttribute('aria-valuetext', time || 'No song loaded');
  }
  ['timeupdate','durationchange','emptied','error'].forEach(ev => au.addEventListener(ev, syncMusicTime));
  seekMusic.addEventListener('input', () => {
    if (!seekMusic.disabled) au.currentTime = seekMusic.valueAsNumber;
    syncMusicTime();
  });
  ['play', 'pause'].forEach(ev => au.addEventListener(ev, paintMusic));

  // ---- the lyrics follow the song (Dec 26, 2026) ----
  // lyrics.js holds when each slide and line starts in EL YOU. Both versions, with vocals and
  // minus one, have the same timing. Next, Back and the lyrics list still work: the song takes
  // over again at its next line. Only the song's own lyrics (or title) slide ever moves.
  let sung = null; // the slide and line being sung, or null when no song leads
  let sungCue = -1; // the cue that was up when the song last moved the lyrics
  function songLyrics() {
    const f = mList && mIdx >= 0 && !mErr && mList[mIdx].f;
    const key = f && Object.keys(S.LYR).find(k => (S.LYR[k].follows || []).includes(f));
    return key && S.LYR[key].times.length === S.stanzas(key).length ? { key, times: S.LYR[key].times } : null;
  }
  function followSong() {
    const lyr = $('follow').checked && songLyrics();
    if (!lyr) { if (sung) { sung = null; send(stateMsg({ line: -1 })); } return; }
    if (au.paused && (!sung || state.i !== sungCue)) return;
    const t = au.currentTime, at = { step: 0, line: -1 };
    lyr.times.forEach((slide, k) => { if (t >= slide[0]) { at.step = k + 1; at.line = 0; slide.slice(1).forEach((s, j) => { if (t >= s) at.line = j; }); } });
    // The short tracks stop before the first sung outro line. Keep the entire slide lit.
    if (mList[mIdx].allOutro && at.step === lyr.times.length) at.line = -2;
    const c = CUES[state.i], back = state.i !== sungCue && c.lyrics === lyr.key; // back on the lyrics: catch up at once
    sungCue = state.i;
    if (!back && sung && sung.step === at.step && sung.line === at.line) return;
    sung = at;
    const i = CUES.findIndex(x => x.lyrics === lyr.key);
    const here = c.lyrics === lyr.key, title = state.i === i - 1 && c.kind === 'title' && at.step > 0; // still on the song's title slide
    if ((here && state.step !== at.step) || title) go(Object.assign({}, state, { i, step: at.step }));
    else if (here) send(stateMsg());
  }
  setInterval(followSong, 100);
  ['timeupdate', 'seeked', 'ended'].forEach(ev => au.addEventListener(ev, followSong)); // a hidden page slows timers down
  au.addEventListener('play', () => { sung = null; followSong(); }); // back to the song's place at once
  $('follow').addEventListener('change', () => { $('follow').blur(); followSong(); }); // Space stays Next
  const ALL = []; // [the cue's list, index] of every program song once; the quick cues have their own buttons
  { const seen = new Set(quickPaths); for (const c of CUES) (c.music || []).forEach((song, k) => { if (!seen.has(song.f)) { seen.add(song.f); ALL.push([c.music, k]); } }); }
  function paintMusic() {
    const c = CUES[state.i], list = c.music;
    const playing = mList && !au.paused && !mErr;
    $('mplay').classList.toggle('playing', playing);
    $('playLabel').textContent = playing ? 'Pause' : 'Play';
    Array.from($('beds').children).forEach((button, i) => {
      button.classList.toggle('on', !!playing && mList[mIdx].f === window.TJ_BEDS[i].f);
    });
    $('mplay').disabled = !list && !mList;
    $('mnext').disabled = !mList || mIdx + 1 >= mList.length;
    $('mfade').disabled = au.paused;
    $('mnow').textContent = mErr ? ($('unlock') && paths.has(mList[mIdx].f) && !songURL[mList[mIdx].f] ? 'Not loaded yet: ' : 'File missing: ') + mList[mIdx].t : mList && mIdx >= 0 ? (au.paused ? 'Paused: ' : 'Playing: ') + mList[mIdx].t : 'Nothing playing';
    const box = $('msongs'), top = box.scrollTop; box.innerHTML = '';
    const heading = t => { const h = document.createElement('div'); h.className = 'label'; h.textContent = t; box.appendChild(h); };
    const row = (from, k, own) => {
      const b = document.createElement('button');
      b.textContent = from[k].t;
      if (mList && mIdx >= 0 && mList[mIdx].f === from[k].f && mList[mIdx].t === from[k].t) b.classList.add('on');
      if (own && k === mSel) b.style.outline = '1px dashed var(--line)';
      b.addEventListener('click', () => { if (own) mSel = k; mPick = c.id; playSong(from, k); });
      box.appendChild(b);
    };
    // The slide's own songs first, then every other song of the program, on every slide.
    // One picked from another slide keeps its own list, so a dinner song still runs on to the next.
    const own = new Set((list || []).map(song => song.f));
    // Songs started by hand on the host's cue come first, so they are not buried under a playlist.
    if (list) { heading('This slide'); for (const manual of [true, false]) list.forEach((song, k) => { if (!!song.manual === manual) row(list, k, true); }); }
    heading(list ? 'All other songs' : 'All songs');
    ALL.filter(([from, k]) => !own.has(from[k].f)).forEach(([from, k]) => row(from, k, false));
    // Keep the list where the operator left it, but bring a newly started song into view.
    const on = box.querySelector('.on'), id = on ? mList[mIdx].f : '';
    box.scrollTop = box.dataset.cue === CUES[state.i].id ? top : 0;
    if (on && (box.dataset.cue === CUES[state.i].id ? id !== box.dataset.song : own.has(id))) {
      const b = box.getBoundingClientRect(), r = on.getBoundingClientRect();
      if (r.top < b.top || r.bottom > b.bottom) box.scrollTop += r.top - b.top - (b.height - r.height) / 2;
    }
    box.dataset.cue = CUES[state.i].id; box.dataset.song = id;
  }
  // media/soaring/ holds Tommy and Jeyan's own songs: they play online without a password.
  const paths = new Set(CUES.flatMap(c => c.music || []).map(j => j.f).filter(path => !quickPaths.has(path) && !path.startsWith('media/soaring/')));
  // ---- the program songs (Dec 25, 2026) ----
  // Online they are encrypted, because this page and its files are public. The photo server gives
  // the key to a laptop that has the photo control password: typed once (here, for the voting or
  // for the phone remote), then the songs load by themselves. The booth's copy has them unlocked.
  let songsBusy = false, songsTimer = 0;
  const saySongs = t => { $('packStatus').textContent = t; };
  const songsLeft = () => Array.from(paths).filter(path => !songURL[path]);
  async function songsKey(pw) {
    const res = await fetch('https://upload.tomyjeyan.com/admin/songs', { headers: { 'X-Admin-Password': pw }, signal: AbortSignal.timeout(20000) });
    if (res.status === 403) return null;
    const hex = res.ok ? (await res.json()).key.trim() : '';
    if (!/^[0-9a-f]{64}$/i.test(hex)) throw Error();
    return crypto.subtle.importKey('raw', Uint8Array.from(hex.match(/../g), h => parseInt(h, 16)), 'AES-GCM', false, ['decrypt']);
  }
  async function loadSongs(typed) {
    if (!$('unlock') || songsBusy || !songsLeft().length) return;
    clearTimeout(songsTimer);
    let saved = [];
    try { saved = [localStorage.getItem(VPW), localStorage.getItem('tj-show-remote-pw')]; } catch (e) {}
    const tries = typed ? [typed] : Array.from(new Set(saved.filter(Boolean)));
    if (!tries.length) { $('unlock').hidden = false; return; }
    songsBusy = true; $('unlock').hidden = true;
    saySongs('Loading the songs\u2026');
    try {
      let key = null;
      for (const pw of tries) {
        key = await songsKey(pw);
        if (key) { if (typed) { try { localStorage.setItem(VPW, typed); } catch (e) {} } break; }
      }
      if (!key) { $('unlock').hidden = false; saySongs('That password didn\u2019t work. Try again.'); return; }
      const queue = songsLeft();
      const say = () => saySongs('Loading the songs\u2026 ' + (paths.size - songsLeft().length) + ' of ' + paths.size);
      say();
      await Promise.all([1, 2, 3, 4].map(async () => {
        for (let path; (path = queue.shift());) {
          try {
            const res = await fetch('sound-pack/' + path.split('/').pop().replace(/\.mp3$/, '.bin'), { signal: AbortSignal.timeout(120000) });
            if (!res.ok) throw Error();
            const bytes = new Uint8Array(await res.arrayBuffer());
            const audio = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: new TextEncoder().encode(path) }, key, bytes.subarray(12));
            if (!songURL[path]) songURL[path] = URL.createObjectURL(new Blob([audio], { type: 'audio/mpeg' }));
          } catch (e) { continue; }
          say(); paintMusic();
        }
      }));
      if (songsLeft().length) throw Error();
      saySongs('All ' + paths.size + ' songs are ready.');
    } catch (e) {
      const n = paths.size - songsLeft().length;
      saySongs((n ? n + ' of ' + paths.size + ' songs are ready. ' : 'The songs didn\u2019t load. ') + 'Check the internet: it tries again by itself.');
      songsTimer = setTimeout(() => loadSongs(typed), 15000);
    } finally { songsBusy = false; }
  }
  if ($('unlock')) {
    $('unlock').addEventListener('submit', e => {
      e.preventDefault();
      const pw = $('songpw').value.trim();
      if (!pw) return;
      $('songpw').value = ''; $('songpw').blur();
      loadSongs(pw);
    });
    loadSongs();
  }
  for (const song of window.TJ_BEDS) {
    const b = document.createElement('button');
    const [, title, duration] = song.t.split(' · ');
    b.textContent = title;
    const time = document.createElement('small');
    time.textContent = duration;
    b.appendChild(time);
    b.title = 'Play ' + title + ' now and replace current music';
    b.onclick = () => playSong([song], 0);
    $('beds').appendChild(b);
  }
  $('mplay').addEventListener('click', () => {
    const list = CUES[state.i].music;
    if (au.paused && mList && au.src && (!list || mList === list || mPick === CUES[state.i].id || window.TJ_BEDS.includes(mList[mIdx]))) { clearInterval(fadeT); fadeT = null; au.volume = mVol; startAudio(); }
    else if (au.paused && list) playSong(list, Math.min(mSel, list.length - 1));
    else au.pause();
  });
  $('mnext').addEventListener('click', () => { if (mList && mIdx + 1 < mList.length) playSong(mList, mIdx + 1); });
  // Only a video that starts on the wall calls this by itself. The silent reveal film (S15) is
  // not a video cue, so the entrance song plays on under it.
  function fadeMusic(ms) {
    if (au.paused) return; clearInterval(fadeT);
    const v0 = au.volume, t0 = Date.now();
    fadeT = setInterval(() => { const k = Math.min(1, (Date.now() - t0) / ms); au.volume = v0 * (1 - k); if (k >= 1) { clearInterval(fadeT); fadeT = null; au.pause(); au.volume = mVol; } }, 50);
  }
  $('mfade').addEventListener('click', () => fadeMusic(3000));
  $('mvol').addEventListener('input', e => { mVol = +e.target.value; if (!fadeT) au.volume = mVol; });
  const paint0 = paint; paint = function () { paint0(); mSel = 0; paintMusic(); };

  // ---- phone remote (Dec 22, 2026) ----------------------------------------------
  // Phones drive this page through the relay on the photo Worker (wss://upload.tomyjeyan.com/show/ws).
  // This page stays the brain: it sends its state, and runs the phones' commands through the same
  // functions as its own buttons. If the relay can't be reached, nothing else here changes.
  const RPW = 'tj-show-remote-pw';
  const relayURL = (() => {
    const q = new URLSearchParams(location.search).get('relay');
    const local = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    return q && local && /^wss?:\/\//.test(q) ? q : 'wss://upload.tomyjeyan.com/show/ws';
  })();
  let rws = null, rTry = 0, rTimer = 0, rPhones = 0, rBad = false, rLast = '';
  let mBlocked = false; // Chrome refused to start a song: nobody has clicked this page since it loaded
  const rget = () => { try { return localStorage.getItem(RPW) || ''; } catch (e) { return ''; } };
  function rpaint() {
    const open = rws && rws.readyState === 1;
    $('rconn').classList.toggle('ok', !!open);
    $('rconnText').textContent = rBad ? 'Phone remote: wrong password' : !rget() ? 'Phone remote off' :
      open ? 'Phone remote · ' + rPhones + (rPhones === 1 ? ' phone' : ' phones') : 'Phone remote connecting…';
  }
  function rconnect() {
    clearTimeout(rTimer);
    if (rws) { try { rws.onclose = null; rws.close(); } catch (e) {} rws = null; }
    const pw = rget();
    rpaint();
    if (!pw) return;
    let ws;
    try { ws = new WebSocket(relayURL); } catch (e) { rretry(); return; }
    rws = ws;
    ws.onopen = () => { rTry = 0; rBad = false; ws.send(JSON.stringify({ type: 'auth', password: pw, role: 'laptop', name: 'Booth laptop' })); rLast = ''; rsend(true); rpaint(); };
    ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.type === 'presence') { rPhones = m.phones; rpaint(); }
      else if (m.type === 'cmd') rapply(m);
    };
    ws.onclose = (e) => { if (rws !== ws) return; rws = null; if (e.code === 4003) { rBad = true; rpaint(); return; } rpaint(); rretry(); };
  }
  function rretry() { rTimer = setTimeout(rconnect, [1, 2, 5, 10][Math.min(rTry++, 3)] * 1000); }
  function rsnap() {
    const c = CUES[state.i];
    const video = c.kind === 'video' && vs && vs.id === c.id ? { id: vs.id, t: vs.t || 0, d: vs.d || 0, paused: !!vs.paused, ended: !!vs.ended, err: !!vs.err, vol: +$('vvol').value } : null;
    const music = mList && mIdx >= 0 ? { title: mList[mIdx].t, paused: au.paused, t: au.currentTime || 0, d: au.duration || 0, err: mErr, vol: mVol, blocked: mBlocked && au.paused } : null;
    return { type: 'state', state, at: stateAt, cue: { id: c.id, sn: c.sn, label: c.label, n: CUES.length }, video, music, levels: { musicMuted: au.muted, videoMuted, music: mVol, video: +$('vvol').value }, screen: !!((screenWin && !screenWin.closed) || Date.now() - lastHello < 4000) };
  }
  // Sends when something a phone shows has changed (or always, with force); progress rides the 2 s tick.
  function rsend(force) {
    if (!rws || rws.readyState !== 1) return;
    const m = rsnap();
    // While something plays, its progress rides the 2 s tick; while paused, a seek must still reach the phones.
    const still = (x) => x.paused || x.ended ? Math.round(x.t) : -1;
    const key = JSON.stringify([m.state, m.levels, m.video && [m.video.id, m.video.paused, m.video.ended, m.video.err, m.video.vol, !!m.video.d, still(m.video)], m.music && [m.music.title, m.music.paused, m.music.err, m.music.vol, m.music.blocked, !!m.music.d, still(m.music)], m.screen]);
    if (!force && key === rLast) return;
    rLast = key;
    try { rws.send(JSON.stringify(m)); } catch (e) {}
  }
  function rapply(m) {
    if (m.cmd === 'next') go(S.next(state));
    else if (m.cmd === 'prev') go(S.prev(state));
    else if (m.cmd === 'go') {
      const i = m.id ? CUES.findIndex(c => c.id === m.id) : m.i;
      if (i >= 0) go({ i, step: m.id ? 0 : m.step, black: false, mono: false });
    }
    else if (m.cmd === 'black') go(Object.assign({}, state, { black: !state.black }));
    else if (m.cmd === 'mono') go(Object.assign({}, state, { mono: !state.mono }));
    else if (m.cmd === 'view') { if (['wall', 'lanterns'].includes(m.v)) go(S.view(state, m.v)); }
    else if (m.cmd === 'song') { // song number `index` of cue `id`, whichever slide is up
      const c = CUES.find(x => x.id === m.id);
      if (c && c.music && c.music[m.index]) { if (c === CUES[state.i]) mSel = m.index; mPick = CUES[state.i].id; playSong(c.music, m.index); }
    }
    else if (m.cmd === 'mute') {
      if (['music','video'].includes(m.media) && typeof m.muted === 'boolean') setMute(m.media, m.muted);
      return;
    } else if (m.cmd === 'volume') {
      if (!['video','music'].includes(m.media) || !Number.isFinite(m.level) || m.level < 0 || m.level > 1) return;
      const slider = $(m.media[0] + 'vol');
      slider.value = m.level;
      slider.dispatchEvent(new Event('input'));
      return;
    } else if (m.cmd === 'quick') {
      const song = window.TJ_BEDS[m.index];
      if (!song) return;
      playSong([song], 0);
    } else if (m.cmd === 'seek') {
      if (!Number.isFinite(m.t) || m.t < 0) return;
      if (m.media === 'video' && vs && vs.id === CUES[state.i].id && vs.id === m.track && vs.d && !vs.err) {
        pendingVideoSeek = vs.id;
        vcmd('seek', { t: Math.min(m.t, vs.d) });
        return; // Wait for the screen's updated position.
      }
      if (m.media === 'music' && mList?.[mIdx]?.t === m.track && Number.isFinite(au.duration) && !mErr) {
        au.currentTime = Math.min(m.t, au.duration);
        syncMusicTime();
      }
    } else if (m.cmd === 'video') {
      if (m.v === 'play' || m.v === 'pause' || m.v === 'restart') vcmd(m.v);
      else if (m.v === 'back' || m.v === 'fwd') vcmd('seek', { t: (vs ? vs.t : 0) + (m.v === 'fwd' ? 10 : -10) });
      else { const el = $('vvol'), v = Math.max(0, Math.min(1, Math.round((+el.value + (m.v === 'volup' ? 0.1 : -0.1)) * 20) / 20)); el.value = v; vcmd('volume', { v }); }
    } else if (m.cmd === 'music') {
      if (m.m === 'play') {
        if (au.paused || fadeT) $('mplay').click();
      }
      else if (m.m === 'pause') { if (!au.paused) { clearInterval(fadeT); fadeT = null; au.pause(); au.volume = mVol; } }
      else if (m.m === 'next') $('mnext').click();
      else if (m.m === 'fade') $('mfade').click();
      else { mVol = Math.max(0, Math.min(1, Math.round((mVol + (m.m === 'volup' ? 0.1 : -0.1)) * 20) / 20)); $('mvol').value = mVol; if (!fadeT) au.volume = mVol; }
    }
    rsend(true);
  }
  $('rconn').addEventListener('click', () => {
    const p = prompt('Photo control password, so phones can drive this show (leave empty to turn the phone remote off):', '');
    if (p === null) return;
    try { if (p.trim()) localStorage.setItem(RPW, p.trim()); else localStorage.removeItem(RPW); } catch (e) {}
    rBad = false; rTry = 0; rconnect(); loadSongs();
  });
  const paint2 = paint; paint = function () { paint2(); rsend(); };
  const paintVideo0 = paintVideo; paintVideo = function () {
    paintVideo0();
    const sought = pendingVideoSeek && vs && pendingVideoSeek === vs.id;
    pendingVideoSeek = null;
    rsend(!!sought);
  };
  au.addEventListener('playing', () => { mBlocked = false; rsend(); });
  ['play', 'pause', 'error', 'durationchange', 'seeked'].forEach(ev => au.addEventListener(ev, () => rsend()));
  $('mvol').addEventListener('input', () => rsend());
  $('vvol').addEventListener('input', () => rsend());
  setInterval(() => { if ((vs && !vs.paused && !vs.ended) || !au.paused) rsend(true); }, 2000);
  setInterval(() => { if (rws && rws.readyState === 1) { try { rws.send('{"type":"ping"}'); } catch (e) {} } }, 25000);
  rconnect();

  pv.addEventListener('load', () => S.post([pv.contentWindow], { type: 'state', state, at: stateAt }, { noBC: true }));
  paint();
})();
