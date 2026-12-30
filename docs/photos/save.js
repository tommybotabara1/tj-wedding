/* Saving a photo, a video or a lantern card to the guest's own phone or computer.
   Photos and videos come from the Worker as a real download (&dl=1), which also
   works where a file made in the page doesn't. An iPhone gets the share menu for
   pictures, because "Save Image" there is the way into its Photos. */

import { downloadUrl, linkOver, fitLines } from './lib/gallery-ui.js?v=11';

const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const inApp = /FBAN|FBAV|FB_IAB|Instagram|Messenger/i.test(ua); // Messenger's own browser may block downloads
const BROWSER = isIOS ? 'Safari' : 'Chrome';
const HINT = 'If nothing was saved, open this page in ' + BROWSER + ' and try again.';

function follow(href, name) {
  const a = document.createElement('a');
  a.href = href;
  a.download = name || '';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/* → 'shared', 'closed' (they shut the menu), or '' when this browser can't. */
async function share(blob, name) {
  const file = new File([blob], name, { type: 'image/jpeg' });
  if (!navigator.canShare || !navigator.canShare({ files: [file] })) return '';
  try {
    await navigator.share({ files: [file] });
    return 'shared';
  } catch (e) {
    return e && e.name === 'AbortError' ? 'closed' : '';
  }
}

/* One photo or video. href is its signed link. → what to tell the guest. */
export async function saveItem(kind, href) {
  if (linkOver(href, Date.now())) return 'This page has been open a long time. Reload it, then try again.';
  if (kind === 'photo' && isIOS) {
    try {
      const r = await fetch(href);
      if (r.ok && await share(await r.blob(), 'tommy-and-jeyan.jpg')) return '';
    } catch (e) { /* the download below */ }
  }
  follow(downloadUrl(href));
  return inApp ? HINT : 'Your download is starting.';
}

/* ---------- a lantern card as one picture ---------- */

const W = 1080, PAD = 54, GAP = 14, TILE = (W - 2 * PAD - 4 * GAP) / 5, TALL = TILE * 1.25;
const SERIF = '"Cormorant Garamond", Georgia, serif', SANS = 'Montserrat, Arial, sans-serif';

const loadImage = (src) => new Promise((ok, no) => {
  const img = new Image();
  img.crossOrigin = 'anonymous'; // or the canvas can't be saved
  img.onload = () => ok(img);
  img.onerror = () => no(new Error('image'));
  img.src = src;
});

/* card: {name, sum, prize, squares: [{label, line, free, src or ''}]} → a JPEG blob */
export async function cardPicture(card) {
  const [images] = await Promise.all([
    Promise.all(card.squares.map((s) => (s.src ? loadImage(s.src) : null))),
    ...['italic 400 40px ', '600 40px ', '500 40px '].map((f) => document.fonts.load(f + SERIF)),
    ...['400 20px ', '500 20px ', '600 20px '].map((f) => document.fonts.load(f + SANS)),
  ]);
  const top = card.prize ? 372 : 322;
  const H = Math.round(top + 5 * TALL + 4 * GAP + 200);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.textAlign = 'center';
  const text = (t, y, font, color) => { g.font = font; g.fillStyle = color; g.fillText(t, W / 2, y); };

  g.fillStyle = '#150d09';
  g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, 0, 0, W / 2, 0, 900);
  glow.addColorStop(0, '#5a321c');
  glow.addColorStop(1, 'rgba(90,50,28,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);

  text('Light the Lanterns', 104, 'italic 400 56px ' + SERIF, '#d8bc82');
  let size = 104;
  do { g.font = '600 ' + size + 'px ' + SERIF; size -= 4; } while (g.measureText(card.name).width > W - 2 * PAD && size > 40);
  text(card.name, 206, g.font, '#fffdfa');
  text(card.sum, 266, '400 34px ' + SANS, '#f4eddd');
  if (card.prize) text(card.prize, 318, '600 34px ' + SANS, '#d8bc82');

  card.squares.forEach((s, i) => {
    const x = PAD + (i % 5) * (TILE + GAP), y = top + Math.floor(i / 5) * (TALL + GAP), mid = x + TILE / 2;
    const shape = () => { g.beginPath(); g.roundRect(x, y, TILE, TALL, 22); };
    if (s.line) { // the first row they finished glows
      g.save();
      g.shadowColor = 'rgba(255,178,74,.9)'; g.shadowBlur = 26;
      g.fillStyle = '#ffb84f';
      g.beginPath(); g.roundRect(x - 5, y - 5, TILE + 10, TALL + 10, 26); g.fill();
      g.restore();
    }
    g.save();
    shape(); g.clip();
    g.fillStyle = '#fbf9f4';
    g.fillRect(x, y, TILE, TALL);
    const img = images[i];
    if (s.free) {
      const r = g.createRadialGradient(mid, y + TALL * .45, 0, mid, y + TALL * .45, TALL * .7);
      r.addColorStop(0, '#fff1a8'); r.addColorStop(.6, '#ffb84f'); r.addColorStop(1, '#c85f18');
      g.fillStyle = r;
      g.fillRect(x, y, TILE, TALL);
      g.font = '600 52px ' + SERIF; g.fillStyle = '#4a200e';
      g.fillText('T & J', mid, y + TALL / 2 + 16);
    } else {
      if (img) {
        const k = Math.max(TILE / img.naturalWidth, TALL / img.naturalHeight);
        const w = TILE / k, h = TALL / k;
        g.drawImage(img, (img.naturalWidth - w) / 2, (img.naturalHeight - h) / 2, w, h, x, y, TILE, TALL);
        const dark = g.createLinearGradient(0, y + TALL * .55, 0, y + TALL);
        dark.addColorStop(0, 'rgba(5,4,3,0)'); dark.addColorStop(1, 'rgba(5,4,3,.88)');
        g.fillStyle = dark;
        g.fillRect(x, y + TALL * .55, TILE, TALL * .45);
      }
      g.font = (img ? '600' : '500') + ' 24px ' + SANS;
      g.fillStyle = img ? '#fff' : '#5c554c';
      const lines = fitLines(s.label, (t) => g.measureText(t).width <= TILE - 18);
      const first = img ? y + TALL - 16 - (lines.length - 1) * 27 : y + TALL / 2 + 8 - (lines.length - 1) * 14;
      lines.forEach((t, n) => g.fillText(t, mid, first + n * 27));
    }
    g.restore();
  });

  text('Tommy & Jeyan', H - 92, '500 66px ' + SERIF, '#fffdfa');
  text('December 27, 2026', H - 46, '400 30px ' + SANS, '#f4eddd');
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('blob'))), 'image/jpeg', .92));
}

/* → {say: what to tell the guest, picture: the blob, when they have to press and hold it} */
export async function saveCard(blob, name) {
  const file = 'light-the-lanterns-' + (name.normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'card') + '.jpg';
  if (isIOS && await share(blob, file)) return { say: '' };
  if (isIOS || inApp) return { say: 'Press and hold the card to save it.', picture: blob };
  const url = URL.createObjectURL(blob);
  follow(url, file);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return { say: 'Your card is saved in your downloads.' };
}
