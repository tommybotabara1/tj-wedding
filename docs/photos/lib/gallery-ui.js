/* Small pure helpers for the gallery. */

export const shownName = (guest) => String(guest || '').trim() || 'A guest';

/* A time on the wedding's clock (Philippines), wherever the phone is. */
export function clockTime(ms) {
  const d = new Date(ms + 8 * 3600 * 1000);
  const h = d.getUTCHours();
  return (h % 12 || 12) + ':' + String(d.getUTCMinutes()).padStart(2, '0') + (h < 12 ? ' AM' : ' PM');
}

/* The small picture for the grid: the copy's own link opens it too. */
export const thumbUrl = (copy) => copy.replace('/copy?', '/thumb?');

/* The items of `more` not already in `have`: a photo sent between two pages
   pushes the last one of the page before onto the next. */
export function addNew(have, more) {
  const ids = new Set(have.map((x) => x.id));
  return more.filter((x) => !ids.has(x.id));
}

export const step = (i, d, n) => Math.min(n - 1, Math.max(0, i + d));
