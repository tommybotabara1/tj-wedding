/* What phones and the big screen read: contest status, voting, the screen
   feed, and toItem(), the one place an entry becomes the Item shape that
   /contest, /screen and /admin all share. */

import { Fail, clean } from './http.js';
import { mediaUrl } from './media.js';
import { cardFor, promptOf, nameKey, FREE } from '../../../docs/photos/lib/card.js';
import { contestOpen, acceptingEntries, onWall, tally, opensAt } from './contest.js';
import { listMoments, getMoment, entriesByIds, recentEntries, voteCounts, myVotes, castVote, getSettings, getResults, lanternEntries } from './store.js';
import { board, ranking, standings, screenNow, cardId } from './lanterns.js';

const WALL_SIZE = 40;
const GALLERY_PAGE = 120; // a page's links are signed one by one, so not all at once
const GALLERY_MAX = 5000;
const WALL_SCAN = 120; // newest rows to look through; some will be held or hidden

// Item: {id, n?, kind, guest, moment: title|null, copy, orig}.
// moment may be a moment row, a title string, or null (a plain share).
export async function toItem(entry, moment, origin, env, nowMs, n) {
  const title = moment == null ? null : typeof moment === 'string' ? moment : moment.title;
  const item = { id: entry.id };
  if (n != null) item.n = n;
  item.kind = entry.kind;
  item.guest = entry.guest;
  item.moment = title || null;
  item.copy = await mediaUrl(origin, env.MEDIA_KEY, entry.id, 'copy', nowMs);
  // Only a video needs its original (to play it); a photo is shown from its copy.
  item.orig = entry.kind === 'video' ? await mediaUrl(origin, env.MEDIA_KEY, entry.id, 'orig', nowMs) : null;
  return item;
}

export const isLive = (e) => !!e && !e.removed_at && e.operator !== 'hidden';

// The moment's shortlist as live entries with their stored position (1-5),
// plus the ids that dropped out (removed or hidden). Positions never shift, so
// numbers guests already saw on the screen stay true.
export async function liveShortlist(svc, moment) {
  const byId = new Map((await entriesByIds(svc.db, moment.shortlist)).map((r) => [r.id, r]));
  const live = [];
  const gone = new Set();
  moment.shortlist.forEach((id, i) => {
    const e = byId.get(id);
    if (isLive(e)) live.push({ entry: e, n: i + 1 });
    else gone.add(id);
  });
  return { live, gone };
}

// A removed or hidden winner reads as no winner, the same as 'none'. A winner
// awarded directly (never on a shortlist) is returned without a number.
export async function winnerItem(env, svc, moment, live, origin, now) {
  if (moment.phase !== 'revealed' || !moment.winner || moment.winner === 'none') return null;
  const hit = live.find((x) => x.entry.id === moment.winner);
  if (hit) return toItem(hit.entry, moment, origin, env, now, hit.n);
  if (moment.shortlist.includes(moment.winner)) return null; // it was shortlisted, and has since gone
  const e = (await entriesByIds(svc.db, [moment.winner]))[0];
  return isLive(e) ? toItem(e, moment, origin, env, now) : null;
}

/* One lantern card's photos, oldest first: [{square, ready, ...Item}]. Given a
   row, only its squares, each with the newest photo sent for it. `ready` is
   false when there is no small copy to show, or the operator hid the photo. */
export async function cardPhotos(env, svc, settings, card, origin, line) {
  let mine = (await lanternEntries(svc.db, settings.practice)).filter((r) => cardId(r.device, r.guest) === card);
  if (line) mine = line.map((q) => mine.filter((r) => r.square === q).pop()).filter(Boolean);
  mine = mine.slice(0, 90);
  const rows = new Map((await entriesByIds(svc.db, mine.map((r) => r.id))).map((e) => [e.id, e]));
  const photos = [];
  for (const r of mine) {
    const e = rows.get(r.id);
    if (e) photos.push({ square: r.square, ready: !!e.copy_id && isLive(e), ...(await toItem(e, null, origin, env, svc.now())) });
  }
  return photos;
}

export async function contest(request, env, svc) {
  const url = new URL(request.url);
  const origin = url.origin;
  const device = clean(url.searchParams.get('device'), 64);
  const now = svc.now();
  const settings = await getSettings(svc.db);
  const open = contestOpen(settings, now, opensAt(env));
  const mine = device ? await myVotes(svc.db, device) : {};

  const moments = [];
  for (const m of await listMoments(svc.db)) {
    const { live } = await liveShortlist(svc, m);
    const out = { id: m.id, title: m.title, hint: m.hint, phase: m.phase, accepting: acceptingEntries(m, open) };
    if (m.phase !== 'entries') out.shortlist = await Promise.all(live.map((x) => toItem(x.entry, m, origin, env, now, x.n)));
    out.myVote = live.some((x) => x.entry.id === mine[m.id]) ? mine[m.id] : null;
    out.winner = await winnerItem(env, svc, m, live, origin, now);
    moments.push(out);
  }
  return { open, practice: settings.practice, opensAt: opensAt(env), moments };
}

export async function vote(request, env, svc) {
  let body;
  try { body = await request.json(); } catch { throw new Fail(400, 'bad-request'); }
  const device = clean(body && body.device, 64);
  const entry = clean(body && body.entry, 64);
  if (!device || !entry) throw new Fail(400, 'bad-request');

  const moment = await getMoment(svc.db, clean(body.moment, 40));
  if (!moment) throw new Fail(400, 'bad-request');
  if (moment.phase !== 'voting') throw new Fail(409, 'voting-closed');

  const { live } = await liveShortlist(svc, moment);
  if (!live.some((x) => x.entry.id === entry)) throw new Fail(400, 'not-on-shortlist');

  const settings = await getSettings(svc.db);
  await castVote(svc.db, { moment: moment.id, device, entry, practice: settings.practice, now: svc.now() });
  return { ok: true, myVote: entry };
}

export async function screen(request, env, svc) {
  const origin = new URL(request.url).origin;
  const now = svc.now();
  const settings = await getSettings(svc.db);
  // ?board=1: the LED show's Leaderboard button wants the board whatever the big screen is on.
  const lit = settings.screen.mode.startsWith('lanterns');
  const ranked = lit || new URL(request.url).searchParams.get('board') === '1' ? await ranking(svc, settings) : null;
  const up = lit ? screenNow(settings.screen, ranked.five, now) : settings.screen;
  const mode = up.mode;

  let moment = null;
  const m = mode !== 'wall' && up.moment ? await getMoment(svc.db, up.moment) : null;
  if (m) {
    const { live, gone } = await liveShortlist(svc, m);
    const { total } = tally(m.shortlist, await voteCounts(svc.db, m.id), gone);
    moment = {
      id: m.id,
      title: m.title,
      shortlist: await Promise.all(live.map((x) => toItem(x.entry, m, origin, env, now, x.n))),
      votes: total,
      winner: await winnerItem(env, svc, m, live, origin, now),
    };
  }

  const byId = new Map((await listMoments(svc.db)).map((x) => [x.id, x]));
  const rows = (await recentEntries(svc.db, WALL_SCAN)).filter((e) => onWall(e, settings)).slice(0, WALL_SIZE);
  const wall = await Promise.all(rows.map((e) => toItem(e, e.moment ? byId.get(e.moment) : null, origin, env, now)));

  const lanterns = ranked ? board(settings, ranked) : null;
  if (mode === 'lanterns-check' || mode === 'lanterns-row') {
    // The row everyone is checking, or its winner. Never the card id: it holds the phone's.
    const i = ranked.five.findIndex((c) => c && c.card === up.card);
    const c = ranked.five[i];
    lanterns.row = { place: i + 1, name: c.name };
    if (mode === 'lanterns-check') {
      const ids = cardFor(c.name);
      lanterns.row.photos = (await cardPhotos(env, svc, settings, c.card, origin, c.line)).map(({ square, ...p }) => ({ ...p, label: promptOf(ids[square]).label.replace(/\u00AD/g, '') }));
    }
  }
  return { mode, moment, wall, lanterns, at: now };
}

/* Every Light the Lanterns card once the results are saved, most lanterns first.
   results.misses: photos that don't show what their square asked for, so they
   don't count; results.until: the last photo that was looked at.
   Each card's id is its first photo's: the real one holds the phone's.
   → [{id, name, count, rowAt, prize: 'most' | 1-5 | null, line, rows}] */
export async function finalCards(svc, results) {
  if (!results || !results.lanterns) return [];
  const misses = new Set(results.misses || []);
  const rows = (await lanternEntries(svc.db, false)).filter((r) => !results.until || r.done_at <= results.until);
  const good = new Map(standings(rows.filter((r) => !misses.has(r.id))).map((c) => [c.card, c]));
  const mine = Map.groupBy(rows, (r) => cardId(r.device, r.guest));
  const cards = [...mine].map(([card, list]) => {
    const { count = 0, at = Infinity, rowAt = null, line = null } = good.get(card) || {};
    return { id: list[0].id, name: (results.names || {})[list[0].guest] ?? list[0].guest, count, at, rowAt, line, prize: null, rows: list };
  }).sort((a, b) => b.count - a.count || a.at - b.at || (a.id < b.id ? -1 : 1));
  // Two phones can carry one name: the prize is on the card that did better.
  const award = (name, prize) => {
    const c = cards.find((x) => !x.prize && nameKey(x.name) === nameKey(name));
    if (c) c.prize = prize;
  };
  award(results.lanterns.most.name, 'most');
  results.lanterns.five.forEach((w, i) => award(w.name, i + 1));
  return cards;
}

const cardLine = ({ id, name, count, rowAt, prize }) => ({ id, name, count, rowAt, prize });

/* One card with its photos: GET /card?id=<its first photo>.
   → {id, name, count, rowAt, prize, squares: 25 of {label, ask, line, item, sent, counts}}
     item is null when nothing was sent, or (sent: true) when it can't be shown. */
export async function lanternCard(request, env, svc) {
  const url = new URL(request.url);
  const [settings, results] = await Promise.all([getSettings(svc.db), getResults(svc.db)]);
  const card = (await finalCards(svc, results)).find((c) => c.id === url.searchParams.get('id'));
  if (!card) throw new Fail(404, 'not-found');
  const misses = new Set(results.misses || []);
  const entries = new Map((await entriesByIds(svc.db, card.rows.map((r) => r.id))).map((e) => [e.id, e]));
  const squares = await Promise.all(cardFor(card.rows[0].guest).map(async (id, i) => {
    const line = !!card.line && (id === FREE || card.line.includes(i));
    if (id === FREE) return { free: true, line };
    const { label, ask } = promptOf(id);
    const sent = card.rows.filter((r) => r.square === i);
    // The newest photo for the square that may be shown.
    const e = sent.map((r) => entries.get(r.id)).filter((x) => x && onWall(x, settings)).pop();
    return {
      label: label.replace(/\u00AD/g, ''), ask, line, sent: sent.length > 0,
      counts: sent.some((r) => !misses.has(r.id)),
      item: e ? await toItem({ ...e, guest: card.name }, null, url.origin, env, svc.now()) : null,
    };
  }));
  return { ...cardLine(card), squares };
}

/* Everything the guests sent that is fit to show, newest first, a page at a
   time: GET /gallery?from=0. The first page also brings the final results. */
export async function gallery(request, env, svc) {
  const url = new URL(request.url);
  const from = Math.max(0, parseInt(url.searchParams.get('from'), 10) || 0);
  const now = svc.now();
  const [settings, results, moments, recent] = await Promise.all([
    getSettings(svc.db), getResults(svc.db), listMoments(svc.db), recentEntries(svc.db, GALLERY_MAX),
  ]);
  // The photo booth's pictures moved to the official album (tomyjeyan.com/album/#booth, Jan 2, 2027).
  const rows = recent.filter((e) => !e.practice && e.device !== 'photobooth' && onWall(e, settings));
  const titles = new Map(moments.map((m) => [m.id, m.title]));
  const names = new Map(Object.entries((results && results.names) || {}));
  const item = (e) => toItem({ ...e, guest: names.get(e.guest) ?? e.guest }, titles.get(e.moment) || null, url.origin, env, now);

  const end = from + GALLERY_PAGE;
  const photos = rows.filter((e) => e.kind === 'photo').length;
  const out = {
    total: rows.length, photos, videos: rows.length - photos,
    items: await Promise.all(rows.slice(from, end).map(item)),
    next: end < rows.length ? end : null,
  };
  if (from === 0) {
    const byId = new Map(rows.map((e) => [e.id, e]));
    // A photo taken back or hidden since then drops out, and the rest move up.
    const top = (results && results.top) || {};
    out.top = (await Promise.all(moments.map(async (m) => ({
      id: m.id, title: m.title,
      items: await Promise.all((top[m.id] || []).map((id) => byId.get(id)).filter(Boolean).map(item)),
    })))).filter((m) => m.items.length);
    out.lanterns = (results && results.lanterns) || null;
    out.cards = (await finalCards(svc, results)).map(cardLine);
  }
  return out;
}
