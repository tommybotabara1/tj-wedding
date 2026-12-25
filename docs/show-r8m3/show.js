/* Shared show logic: cue steps, navigation and messaging between the control
 * page and the screen window. Works over https and from a local folder (file://). */
(function () {
  const CUES = window.TJ_CUES || [];
  const LYR = window.TJ_LYRICS || {};

  function stanzas(key) {
    const L = LYR[key];
    if (!L) return [];
    return L.text.replace(/\r/g, '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
  }
  function isPlaceholder(s) { return /^\[.*\]$/.test(s.trim()); }
  function steps(i) {
    const c = CUES[i];
    if (!c) return 1;
    if (c.kind === 'lyrics') return 1 + Math.max(1, stanzas(c.lyrics).length);
    return 1;
  }
  function clamp(st) {
    let i = Math.max(0, Math.min(CUES.length - 1, st.i | 0));
    let step = Math.max(0, Math.min(steps(i) - 1, st.step | 0));
    return Object.assign({}, st, { i, step });
  }
  function next(st) {
    st = clamp(st);
    if (st.step < steps(st.i) - 1) return Object.assign({}, st, { step: st.step + 1, black: false, mono: false, view: '' });
    if (st.i < CUES.length - 1) return Object.assign({}, st, { i: st.i + 1, step: 0, black: false, mono: false, view: '' });
    return st;
  }
  function prev(st) {
    st = clamp(st);
    if (st.step > 0) return Object.assign({}, st, { step: st.step - 1, black: false, mono: false, view: '' });
    if (st.i > 0) { const i = st.i - 1; return Object.assign({}, st, { i, step: steps(i) - 1, black: false, mono: false, view: '' }); }
    return st;
  }

  // Photo wall ('wall') or leaderboard ('lanterns') over the current cue; the same one again takes it off.
  function view(st, v) {
    const on = st.view === v && !st.mono && !st.black;
    return Object.assign({}, st, { black: false, mono: false, view: on ? '' : v });
  }

  // ---- messaging ---------------------------------------------------------
  const listeners = [];
  let bc = null;
  try { bc = new BroadcastChannel('tj-show-r8m3'); bc.onmessage = e => deliver(e.data, 'bc'); } catch (e) { bc = null; }
  window.addEventListener('message', e => { if (e.data && e.data.__tj) deliver(e.data, 'pm', e.source); });
  const seen = new Set();
  function deliver(msg, via, source) {
    if (!msg || !msg.__tj) return;
    if (msg.mid) { if (seen.has(msg.mid)) return; seen.add(msg.mid); if (seen.size > 500) seen.clear(); }
    listeners.forEach(fn => fn(msg, source));
  }
  let mc = 0;
  function post(targets, msg, opts) {
    msg = Object.assign({ __tj: 1, mid: Date.now().toString(36) + '-' + (mc++) + '-' + Math.random().toString(36).slice(2, 6) }, msg);
    (targets || []).forEach(w => { try { if (w && !w.closed) w.postMessage(msg, '*'); } catch (e) {} });
    if (bc && !(opts && opts.noBC)) { try { bc.postMessage(msg); } catch (e) {} }
  }

  window.TJShow = { CUES, LYR, stanzas, isPlaceholder, steps, clamp, next, prev, view, post, on: fn => listeners.push(fn) };
})();
