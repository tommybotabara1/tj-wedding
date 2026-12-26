// Shared laptop and remote symbols. Button text remains the accessible name.
window.showIcon = (() => {
  const paths = {
    prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7',
    black: 'M3 4h18v14H3z M8 21h8 M4 17L20 5',
    mono: 'M12 2Q12 12 2 12Q12 12 12 22Q12 12 22 12Q12 12 12 2Z',
    photos: 'M3 3h18v18H3z M3 16l5-5 4 4 3-3 6 6 M15.5 7.5h.01',
    board: 'M3 21V11h6v10 M9 21V4h6v17 M15 21v-7h6v7 M2 21h20',
    note: 'M9 18V5l12-2v13 M9 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0 M21 16a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
    move: 'M12 2v20 M2 12h20 M9 5l3-3 3 3 M9 19l3 3 3-3 M5 9l-3 3 3 3 M19 9l3 3-3 3',
    qr: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h3v3 M21 14v7h-7',
    view: 'M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12',
    open: 'M2 3h20v14H2z M12 17v4 M7 21h10',
    file: 'M2 6h8l2 2h10v12H2z M2 11h20',
    restart: 'M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6',
    back: 'M11 5l-8 7 8 7z M21 5l-8 7 8 7z',
    fwd: 'M3 5l8 7-8 7z M13 5l8 7-8 7z',
    speaker: 'M2 9h4l6-5v16l-6-5H2z M16 9q3 3 0 6 M19 6q6 6 0 12',
    silent: 'M2 9h4l6-5v16l-6-5H2z M16 9l6 6 M16 15l6-6',
    voldown: 'M2 9h4l6-5v16l-6-5H2z M16 12h6',
    volup: 'M2 9h4l6-5v16l-6-5H2z M16 12h6 M19 9v6'
  };
  const solid = {
    play:'M6 3v18l15-9z', pause:'M5 3h5v18H5zM14 3h5v18h-5z',
    skip:'M4 4v16l12-8zM17 4h3v16h-3z',
    fade:'M2 3h3v18H2zM8 7h3v14H8zM14 11h3v10h-3zM20 16h3v5h-3z'
  };
  return name => {
    const d = paths[name] || solid[name];
    if (!d) return '';
    const style = solid[name] ? 'fill="currentColor"' : 'stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
    return '<svg class="symbol" aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" '+style+'><path d="'+d+'"/></svg>';
  };
})();

window.paintMute = (button, media, muted) => {
  if (button.dataset.muted === String(muted)) return;
  button.dataset.muted = String(muted);
  const action = muted ? 'Unmute' : 'Mute';
  button.title = action + ' ' + media;
  button.setAttribute('aria-label', button.title);
  button.innerHTML = showIcon(muted ? 'silent' : 'speaker') + action;
};
