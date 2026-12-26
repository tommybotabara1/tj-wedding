/* Movable panels on the control page (Dec 26, 2026). The layout is saved on this laptop.
 * Panels move only after "Move panels" is pressed, so nothing shifts by accident during the show. */
(() => {
  const KEY = 'tj-show-layout', $ = id => document.getElementById(id), body = document.body;
  const main = document.querySelector('main'), cols = [...main.querySelectorAll('.col')], splits = [...main.querySelectorAll('.split')];
  const isPanel = p => !!p.dataset.name && p.id !== 'practiceVideo'; // not the Help tour's copy of the video panel
  const panels = () => [...main.querySelectorAll('.panel')].filter(isPanel);
  const snapshot = () => ({
    cols: cols.map(c => [...c.children].filter(isPanel).map(p => p.id)),
    w0: main.style.getPropertyValue('--w0'), w2: main.style.getPropertyValue('--w2'), top: body.classList.contains('decktop')
  });
  const DEFAULT = snapshot();

  function place(p, col, before) {
    if (before === p || (p.parentNode === col && p.nextElementSibling === before)) return;
    // moveBefore keeps the preview and voting frames running; older browsers reload them.
    if (col.moveBefore) col.moveBefore(p, before);
    else { col.insertBefore(p, before); document.dispatchEvent(new CustomEvent('tj-panel-moved', { detail: p.id })); }
  }
  function tidy() {
    cols.forEach(c => c.classList.toggle('empty', !c.querySelector('.panel')));
    splits.forEach((s, i) => s.classList.toggle('empty', cols[i ? 2 : 0].classList.contains('empty')));
    $('deckSide').textContent = body.classList.contains('decktop') ? 'Show buttons to bottom' : 'Show buttons to top';
  }
  function apply(l) {
    const known = new Set(panels().map(p => p.id));
    (Array.isArray(l.cols) ? l.cols : []).slice(0, 3).forEach((ids, i) => ids.filter(id => known.has(id)).forEach(id => place($(id), cols[i], null)));
    for (const k of ['w0', 'w2']) if (/^\d+px$/.test(l[k])) main.style.setProperty('--' + k, l[k]); else main.style.removeProperty('--' + k);
    body.classList.toggle('decktop', !!l.top);
    tidy();
  }
  function save() { tidy(); try { localStorage.setItem(KEY, JSON.stringify(snapshot())); } catch (e) {} }
  try { const l = JSON.parse(localStorage.getItem(KEY) || 'null'); if (l) apply(l); } catch (e) {}
  tidy();

  function moving(on) {
    if (!on) stop(false);
    body.classList.toggle('moving', on);
    $('movebar').hidden = !on;
    $('moveButton').setAttribute('aria-pressed', on);
    panels().forEach(p => { if (on) p.tabIndex = 0; else p.removeAttribute('tabindex'); });
  }
  $('moveButton').onclick = () => moving(!body.classList.contains('moving'));
  $('moveDone').onclick = () => moving(false);
  $('moveReset').onclick = () => { apply(DEFAULT); try { localStorage.removeItem(KEY); } catch (e) {} };
  $('deckSide').onclick = () => { body.classList.toggle('decktop'); save(); };

  // ---- drag a panel ----
  let drag = null;
  const line = document.createElement('div'); line.className = 'dropline';
  function aim(x, y) {
    const col = cols.find(c => x < c.getBoundingClientRect().right + 5) || cols[2];
    const r = col.getBoundingClientRect();
    if (y < r.top + 40) col.scrollTop -= 14; else if (y > r.bottom - 40) col.scrollTop += 14;
    const before = [...col.children].find(p => { if (p === line || p === drag.p) return false; const b = p.getBoundingClientRect(); return y < b.top + b.height / 2; }) || null;
    if (line.parentNode !== col || line.nextElementSibling !== before) col.insertBefore(line, before);
  }
  function stop(drop) {
    if (!drag) return;
    const { p, ghost } = drag, col = line.parentNode;
    let before = line.nextElementSibling;
    if (before === p) before = p.nextElementSibling;
    line.remove(); ghost.remove(); p.classList.remove('drag'); drag = null;
    if (drop && col) { place(p, col, before); save(); }
  }
  function track(e) {
    drag.ghost.style.left = e.clientX + 12 + 'px'; drag.ghost.style.top = e.clientY + 8 + 'px';
    aim(e.clientX, e.clientY);
  }
  main.addEventListener('pointerdown', e => {
    const p = e.target.closest('.panel');
    if (!body.classList.contains('moving') || !p || e.button || drag) return;
    e.preventDefault();
    const ghost = document.createElement('div'); ghost.id = 'ghost'; ghost.textContent = p.dataset.name; body.append(ghost);
    drag = { p, ghost }; p.classList.add('drag');
    try { main.setPointerCapture(e.pointerId); } catch (x) {}
    track(e);
  });
  // A press on a panel must not focus it, or the clicker's arrows would move the panel, not the show.
  main.addEventListener('mousedown', e => { if (body.classList.contains('moving')) { e.preventDefault(); document.activeElement.blur(); } });
  main.addEventListener('pointermove', e => { if (drag) track(e); });
  main.addEventListener('pointerup', () => stop(true));
  main.addEventListener('pointercancel', () => stop(false));
  addEventListener('keydown', e => {
    if (!body.classList.contains('moving') || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') { if (drag) stop(false); else moving(false); return; }
    const p = document.activeElement;
    if (!p.classList.contains('panel') || !e.key.startsWith('Arrow')) return;
    e.preventDefault(); e.stopPropagation();
    const c = cols.indexOf(p.parentNode);
    if (e.key === 'ArrowUp' && p.previousElementSibling) place(p, cols[c], p.previousElementSibling);
    else if (e.key === 'ArrowDown' && p.nextElementSibling) place(p, cols[c], p.nextElementSibling.nextElementSibling);
    else if (e.key === 'ArrowLeft' && c > 0) place(p, cols[c - 1], cols[c - 1].firstElementChild);
    else if (e.key === 'ArrowRight' && c < 2) place(p, cols[c + 1], cols[c + 1].firstElementChild);
    p.focus(); p.scrollIntoView({ block: 'nearest' }); save();
  }, true);

  // ---- drag a line between columns ----
  splits.forEach((s, i) => {
    let on = false;
    s.addEventListener('pointerdown', e => {
      e.preventDefault(); on = true; s.classList.add('on');
      try { s.setPointerCapture(e.pointerId); } catch (x) {}
    });
    s.addEventListener('pointermove', e => {
      if (!on) return;
      const r = main.getBoundingClientRect(), w = i ? r.right - e.clientX : e.clientX - r.left;
      main.style.setProperty(i ? '--w2' : '--w0', Math.round(Math.max(230, Math.min(w, r.width * .42))) + 'px');
    });
    const end = () => { if (on) { on = false; s.classList.remove('on'); save(); } };
    s.addEventListener('pointerup', end); s.addEventListener('pointercancel', end);
  });
})();
