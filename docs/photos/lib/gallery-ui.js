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

/* The same signed link as a file to save; the Worker names it. */
export const downloadUrl = (href) => href + '&dl=1';

/* Signed links last 6 to 7 hours; a page left open longer has dead ones. */
export const linkOver = (href, now) => Number((/[?&]e=(\d+)/.exec(href) || [])[1]) * 1000 <= now;

/* Words broken into lines, given a test of whether a line fits. */
export function fitLines(words, fits) {
  const lines = [];
  for (const w of String(words).split(/\s+/)) {
    const longer = lines.length ? lines[lines.length - 1] + ' ' + w : w;
    if (lines.length && fits(longer)) lines[lines.length - 1] = longer;
    else lines.push(w);
  }
  return lines;
}

/* The items of `more` not already in `have`: a photo sent between two pages
   pushes the last one of the page before onto the next. */
export function addNew(have, more) {
  const ids = new Set(have.map((x) => x.id));
  return more.filter((x) => !ids.has(x.id));
}

/* What the Top 5 section shows: a moment being voted on, or whose voting has
   ended, shows every photo of its vote (one per phone), any other its saved top five.
   winner: the vote's winner once the couple closed it, or null.
   top: GET /gallery's, moments: GET /contest's
   → [{id, title, voting, ended, accepting, myVote, winner, items: [{...item, n}]}] */
export function topBoard(top, moments) {
  const contest = new Map(moments.map((m) => [m.id, m]));
  const saved = new Map(top.map((m) => [m.id, m]));
  const ids = moments.length ? moments.map((m) => m.id) : top.map((m) => m.id);
  return ids.map((id) => {
    const c = contest.get(id), s = saved.get(id);
    const tidy = new Map((s ? s.items : []).map((it) => [it.id, it.guest]));
    const held = !!(c && c.phase !== 'entries' && c.shortlist && c.shortlist.length);
    const voting = held && c.phase === 'voting';
    const items = held ? c.shortlist.map((it) => ({ ...it, guest: tidy.get(it.id) ?? it.guest }))
      : (s ? s.items : []).map((it, i) => ({ ...it, n: i + 1 }));
    return { id, title: (c || s).title, voting, ended: held && !voting, accepting: !!(c && c.accepting), myVote: held ? c.myVote : null, winner: (held && c.winner && items.find((it) => it.id === c.winner.id)) || null, items };
  }).filter((m) => m.items.length);
}

/* n photos for the preview, a different handful each visit: guests' own photos, never the
   photo booth's, one per guest while there are enough. rnd() is Math.random. */
export function handful(items, n, rnd) {
  const ok = items.filter((it) => it.kind === 'photo' && it.guest !== 'Photo booth' && !NOT_IN_PREVIEW.has(it.id));
  for (let i = ok.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ok[i], ok[j]] = [ok[j], ok[i]]; }
  const seen = new Set();
  const first = [], again = [];
  for (const it of ok) { const who = shownName(it.guest).toLowerCase(); (seen.has(who) ? again : first).push(it); seen.add(who); }
  return [...first, ...again].slice(0, n);
}
// Made with AI, so not a photo of the day (Tommy, Dec 30, 2026). It stays in the album.
const NOT_IN_PREVIEW = new Set(['F0IaZuLzTRV4']);

/* Whether an item belongs under the album's chosen button: '' is everything,
   'booth' is what the photo booth took (added under this name on Dec 29, 2026). */
export const inAlbum = (it, kind) => !kind || (kind === 'booth' ? it.guest === 'Photo booth' : it.kind === kind);

export const step = (i, d, n) => Math.min(n - 1, Math.max(0, i + d));

/* A lantern card's prize, in words: 'most', a place from 1 to 5, or none. */
export function prizeText(prize) {
  if (prize === 'most') return 'Most lanterns prize';
  return prize ? ['1st', '2nd', '3rd', '4th', '5th'][prize - 1] + ' to light a row' : '';
}

/* The leaderboard's places: cards with the same count share one. */
export const places = (cards) => cards.map((c) => cards.findIndex((x) => x.count === c.count) + 1);
