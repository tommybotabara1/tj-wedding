/* Light the Lanterns: the full leaderboard, and any player's card opened from it,
   so everyone can see which photo lit which square. The list comes with
   GET /gallery, a card with GET /card?id=. */

import { call, mediaUrl } from './lib/api.js';
import { clockTime, thumbUrl, prizeText } from './lib/gallery-ui.js?v=7';

const ICON_GO = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg>';
const TOTAL = 24;

export function createCards({ base, getPassword, $, el, playIcon, openViewer }) {
  const dialog = $('lcard');
  let run = 0; // a newer open() makes an older answer stale

  /* The prize winners first, then everyone else. A card with nothing lit isn't shown. */
  function drawBoard(all) {
    const cards = all.filter((c) => c.prize || c.count > 0);
    const won = cards.filter((c) => c.prize), rest = cards.filter((c) => !c.prize);
    $('cards').hidden = $('go-cards').hidden = !cards.length;
    $('board-won').hidden = !won.length;
    $('board-rest').hidden = !rest.length;
    const row = (c) => {
      const li = el('li');
      const b = li.appendChild(el('button'));
      b.type = 'button';
      const name = el('span', '', c.name);
      if (c.prize) name.appendChild(el('small', '', prizeText(c.prize)));
      b.append(name, el('em', '', c.count + ' lit'));
      if (c.prize) b.insertAdjacentHTML('beforeend', ICON_GO);
      b.addEventListener('click', () => open(c));
      return li;
    };
    $('board').replaceChildren(...won.map(row));
    $('players').replaceChildren(...rest.map(row));
  }

  function note(text, retry) {
    $('lc-note').textContent = text;
    $('lc-note').hidden = !text;
    $('lc-retry').hidden = !retry;
  }

  function drawHead(c) {
    $('lc-name').textContent = c.name;
    $('lc-sum').textContent = c.count + ' of ' + TOTAL + ' lanterns' + (c.rowAt ? ' · lit a row at ' + clockTime(c.rowAt) : '');
    $('lc-won').textContent = prizeText(c.prize);
    $('lc-won').hidden = !c.prize;
  }

  function drawSquares(card) {
    const list = []; // the photos the viewer steps through
    const tiles = card.squares.map((s) => {
      if (s.free) return el('div', 'q free' + (s.line ? ' ln' : ''), 'T & J');
      const missed = s.sent && !s.counts;
      const cls = 'q' + (s.line ? ' ln' : '') + (missed ? ' miss' : '');
      if (!s.item) return el('div', cls, s.label + (s.sent ? ': photo not shown' : ''));
      const i = list.push({ ...s.item, moment: s.label, ask: s.ask, missed }) - 1;
      const b = el('button', cls);
      b.type = 'button';
      b.setAttribute('aria-label', s.label + (missed ? ', not counted' : '') + (s.item.kind === 'video' ? ', video' : ''));
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.src = thumbUrl(mediaUrl(base, s.item.copy));
      b.append(img, el('span', 'lb', s.label));
      if (missed) b.appendChild(el('span', 'no', 'Not counted'));
      else if (s.item.kind === 'video') b.insertAdjacentHTML('beforeend', playIcon);
      b.addEventListener('click', () => openViewer(list, i, b));
      return b;
    });
    $('lc-grid').replaceChildren(...tiles);
    $('lc-key').textContent = 'Tap a photo to see what its square asked for.'
      + (card.rowAt ? ' The glowing row is the first one they finished.' : '')
      + (list.some((x) => x.missed) ? " A gray photo doesn't show what its square asked for, so it isn't counted." : '');
    $('lc-key').hidden = false;
  }

  async function fill(c) {
    const mine = ++run;
    note('Loading the card…');
    const r = await call(base, 'GET', '/card?id=' + encodeURIComponent(c.id), { password: getPassword(), timeout: 20000 });
    if (mine !== run) return;
    if (!r.ok) {
      note("The card didn't load. Check your signal and try again.", true);
      return;
    }
    note('');
    drawHead(r.body);
    drawSquares(r.body);
  }

  function open(c) {
    drawHead(c);
    $('lc-grid').replaceChildren();
    $('lc-key').hidden = true;
    $('lc-retry').onclick = () => fill(c);
    dialog.showModal();
    dialog.scrollTop = 0;
    document.documentElement.classList.add('viewing');
    fill(c);
  }

  $('lc-close').addEventListener('click', () => dialog.close());
  // However it was closed; the browser puts the focus back on the name.
  dialog.addEventListener('close', () => {
    if (dialog.open) return; // the event comes late: another card is already open
    run++;
    document.documentElement.classList.remove('viewing');
  });

  return { drawBoard };
}
