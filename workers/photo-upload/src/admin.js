/* The control page's API: GET /admin/state and POST /admin/act. Every action
   is one small function in ACTIONS that does its work and returns the line
   for the log; act() then writes the log and answers with the new state. */

import { cardFor, promptOf } from '../../../docs/photos/lib/card.js';
import { Fail, clean, secretMatches, sha256hex } from './http.js';
import { toItem, liveShortlist, winnerItem, cardPhotos } from './public.js';
import { contestOpen, opensAt, onWall, eligible, rankShortlist, tally, assertPhase, VOTE_MAX } from './contest.js';
import { trashEntry } from './entries.js';
import { ranking, screenNow, LANTERNS } from './lanterns.js';
import { markSquare, chooseWinners } from './cards.js';
import {
  listMoments, getMoment, updateMoment, getSettings, getResults, putSetting, setOperator, voteCounts, addLog, recentLog,
  practiceEntries, deletePractice, resetEntries, resetContest, momentEntryCounts, deleteEntry, updateMomentIf, recentEntries, hiddenEntries, shownEntries, waitingEntries, swapShortlist, momentEntries, entriesByIds, getEntry,
} from './store.js';

const SCAN = 300;            // newest entries to look through
const WALL_SIZE = 30;
const CANDIDATES = 30;
const WAITING_SHOWN = 30;    // the true total is in counts.waiting
const HIDDEN_SHOWN = 100;    // the true total is in counts.hidden
const PRACTICE_BEFORE = 6 * 3600_000;   // practice is refused from here...
const PRACTICE_AFTER = 30 * 3600_000;   // ...until here, around the opening time
const PENDING_MS = 5 * 60 * 1000;

// The wedding-day window (practice and reset are refused inside it): its end, or null outside it.
function weddingDayUntil(env, now) {
  const opens = Date.parse(opensAt(env));
  return now >= opens - PRACTICE_BEFORE && now < opens + PRACTICE_AFTER ? opens + PRACTICE_AFTER : null;
}
const bad = () => new Fail(400, 'bad-request');

export async function requireAdmin(request, env) {
  if (!(await secretMatches(request.headers.get('X-Admin-Password'), env.ADMIN_PASSWORD))) {
    throw new Fail(403, 'admin-password');
  }
}

/* ---------- state ---------- */

export async function state(env, svc, origin) {
  const now = svc.now();
  const db = svc.db;
  const settings = await getSettings(db);
  const moments = await listMoments(db);
  const titles = new Map(moments.map((m) => [m.id, m.title]));
  const rows = await recentEntries(db, SCAN); // not removed, original landed

  const items = new Map(); // one signed Item per entry, however many lists it is in
  const item = async (e) => {
    if (!items.has(e.id)) items.set(e.id, await toItem(e, e.moment ? titles.get(e.moment) : null, origin, env, now));
    return items.get(e.id);
  };
  const extra = async (e, more) => ({ ...(await item(e)), ...more });

  const ranked = await ranking(svc, settings);
  const up = screenNow(settings.screen, ranked.five, now);

  const counts = await momentEntryCounts(db);
  const out = [];
  for (const m of moments) {
    const { live, gone } = await liveShortlist(svc, m);
    const t = tally(m.shortlist, await voteCounts(db, m.id), gone);
    const shortlist = [];
    for (const x of live) shortlist.push({ ...(await item(x.entry)), n: x.n, votes: t.counts[x.entry.id] || 0 });

    // The server's own pick: eligible entries only, one per phone, best first.
    const mine = await momentEntries(db, m.id);
    const ranked = rankShortlist(mine, CANDIDATES);
    const proposed = ranked.slice(0, 5);
    const byId = new Map(rows.map((e) => [e.id, e]));
    for (const e of mine) if (!byId.has(e.id)) byId.set(e.id, e);
    const order = ranked.filter((id) => byId.has(id));
    const seen = new Set(order);
    // This moment's own entries first, so the one entry of a quiet moment is never crowded out.
    for (const mine of [true, false]) {
      for (const e of rows) {
        if (!seen.has(e.id) && (e.moment === m.id) === mine && order.length < CANDIDATES) { order.push(e.id); seen.add(e.id); }
      }
    }
    const candidates = [];
    for (const id of order.slice(0, CANDIDATES)) {
      const e = byId.get(id);
      candidates.push(await extra(e, {
        fit: e.fit, quality: e.quality, note: e.note, state: e.check_state, hidden: e.operator === 'hidden', shown: e.operator === 'shown',
      }));
    }

    out.push({
      id: m.id, title: m.title, phase: m.phase, entryCount: counts[m.id] || 0, shortlist, shortlistIds: m.shortlist, proposed, candidates, tally: t,
      winner: await winnerItem(env, svc, m, live, origin, now),
    });
  }

  const waitingRows = await waitingEntries(db, now - PENDING_MS);
  const waiting = [];
  for (const e of waitingRows.slice(0, WAITING_SHOWN)) waiting.push(await extra(e, { state: e.check_state, note: e.note }));

  const hiddenRows = await hiddenEntries(db);
  const hidden = [];
  for (const e of hiddenRows.slice(0, HIDDEN_SHOWN)) hidden.push(await extra(e, { state: e.check_state, note: e.note, ready: !!e.copy_id }));

  const onWallRows = rows.filter((e) => onWall(e, settings));
  const wall = [];
  for (const e of onWallRows.slice(0, WALL_SIZE)) wall.push(await item(e));

  return {
    settings: {
      contest: settings.contest,
      open: contestOpen(settings, now, opensAt(env)),
      skipCheck: settings.skipCheck,
      practice: settings.practice,
      resetLockedUntil: weddingDayUntil(env, now),
    },
    screen: { mode: up.mode, moment: up.moment || null, ...(up.card ? { card: up.card } : {}) },
    moments: out,
    waiting,
    wall,
    hidden,
    counts: { sent: rows.length, onWall: onWallRows.length, waiting: waitingRows.length, hidden: hiddenRows.length },
    lanterns: { ...lanternState(settings, ranked), final: !!((await getResults(db)) || {}).lanterns },
    gemini: { lastOk: settings.geminiOk, lastError: settings.geminiErr },
    log: await recentLog(db, 10),
  };
}

/* ---------- Light the Lanterns ---------- */

function lanternState(settings, { five, most }) {
  const show = (c) => c && { card: c.card, name: c.name, count: c.count, rowAt: c.rowAt, line: c.line, given: c.given };
  const { closedAt, champion } = settings.lanterns;
  return { total: LANTERNS, closedAt, champion, five: five.map(show), most: most.slice(0, 5).map((c) => ({ card: c.card, name: c.name, count: c.count })) };
}

const saveLanterns = (db, g) => putSetting(db, 'lanterns', JSON.stringify(g));

// One card's photos, newest for each square last: {photos: [{square, ...Item}]}.
export async function lanternPhotos(request, env, svc, origin) {
  let body;
  try { body = await request.json(); } catch { throw bad(); }
  if (!body || typeof body.card !== 'string') throw bad();
  return { photos: await cardPhotos(env, svc, await getSettings(svc.db), body.card, origin) };
}

/* The Photos tab's lists, fetched only when it is open: POST /admin/photos
   {list: 'hidden'}            everything guests can't see, newest first → also {shown}: what the operator put up
   {list: 'moment', moment}    → also {was, current}: what is up for the vote now;
                                 photos: the rest sent for that moment, best first
   {list: 'sent'}              → {moments: {id: {phones, photos}}} for each open vote: what was sent for it but is
                                 not in it, newest first, each with {at, fresh: sent since the wedding, lately};
                                 phones: the marks of the photos in the vote now
   {list: 'all', from}         everything guests can see, newest first → next
   Each photo: Item + {state, hidden, note, ready, phone, square: {label, ask}|null}.
   phone is a one-way mark, only good for telling that two photos share a phone. */
const PHOTOS_PAGE = 60;
const FRESH_MS = 3 * 24 * 3600_000; // how long an entry sent after the wedding counts as new
const phoneOf = async (e) => (await sha256hex('phone:' + e.device)).slice(0, 12);
export async function photos(request, env, svc, origin) {
  let body;
  try { body = await request.json(); } catch { throw bad(); }
  if (!body || typeof body !== 'object') throw bad();
  const now = svc.now();
  const db = svc.db;
  const titles = new Map((await listMoments(db)).map((m) => [m.id, m.title]));
  const show = async (e, more) => {
    const p = e.square == null ? null : promptOf(cardFor(e.guest)[e.square]);
    return {
      ...(await toItem(e, titles.get(e.moment) || null, origin, env, now)),
      state: e.check_state, hidden: e.operator === 'hidden', note: e.note, ready: !!e.copy_id,
      phone: await phoneOf(e),
      square: p ? { label: p.label.replace(/\u00AD/g, ''), ask: p.ask } : null, ...more,
    };
  };
  const all = (rows) => Promise.all(rows.map((e) => show(e)));

  if (body.list === 'hidden') {
    const rows = [...await waitingEntries(db, now - PENDING_MS), ...await hiddenEntries(db)]
      .sort((a, b) => b.created_at - a.created_at || (a.id < b.id ? 1 : -1));
    return { photos: await all(rows), shown: await all(await shownEntries(db)), next: null };
  }
  const settings = await getSettings(db);
  const fits = (e) => onWall(e, settings) && eligible(e);
  if (body.list === 'moment') {
    const m = await momentOf(db, body);
    const { live, gone } = await liveShortlist(svc, m);
    const t = tally(m.shortlist, await voteCounts(db, m.id), gone);
    const up = new Set(live.map((x) => x.entry.id));
    const rest = (await momentEntries(db, m.id)).filter((e) => !up.has(e.id) && fits(e));
    return {
      was: m.shortlist,
      current: await Promise.all(live.map((x) => show(x.entry, { votes: t.counts[x.entry.id] || 0 }))),
      photos: await all(rest), next: null,
    };
  }
  if (body.list === 'sent') {
    const after = Date.parse(opensAt(env)) + 24 * 3600_000;
    const out = {};
    for (const m of (await listMoments(db)).filter((x) => x.phase === 'voting')) {
      const { live } = await liveShortlist(svc, m);
      const up = new Set(live.map((x) => x.entry.id));
      const rest = (await momentEntries(db, m.id, 500)).filter((e) => !up.has(e.id) && fits(e)).sort((a, b) => b.created_at - a.created_at);
      out[m.id] = {
        phones: Object.fromEntries(await Promise.all(live.map(async (x) => [x.entry.id, await phoneOf(x.entry)]))),
        photos: await Promise.all(rest.map((e) => show(e, { at: e.created_at, fresh: e.created_at >= after && e.created_at > now - FRESH_MS }))),
      };
    }
    return { moments: out };
  }
  if (body.list !== 'all') throw bad();
  const from = Number.isInteger(body.from) && body.from > 0 ? body.from : 0;
  const rows = (await recentEntries(db, 5000)).filter(fits);
  return { photos: await all(rows.slice(from, from + PHOTOS_PAGE)), next: from + PHOTOS_PAGE < rows.length ? from + PHOTOS_PAGE : null };
}

/* ---------- actions ---------- */

// What to go back to after a row check: never another row check.
const backOf = (screen, five, now) => {
  const up = screenNow(screen, five, now);
  return up.mode === 'lanterns-check' || up.mode === 'lanterns-row' ? up.back || { mode: 'wall' } : up;
};

const putScreen = (db, mode, moment) =>
  putSetting(db, 'screen', JSON.stringify(moment ? { mode, moment } : { mode }));

async function momentOf(db, body) {
  const m = typeof body.moment === 'string' ? await getMoment(db, body.moment) : null;
  if (!m) throw bad();
  return m;
}

async function entryOf(db, body) {
  const e = typeof body.entry === 'string' ? await getEntry(db, body.entry) : null;
  if (!e) throw new Fail(404, 'no-entry');
  return e;
}

const usable = (e) => !!e && !e.removed_at && !!e.drive_id;

// Who may win a reveal from `closed`: the leaders, or everyone still live if nobody has votes.
async function revealFromClosed(svc, m, winner) {
  const { live, gone } = await liveShortlist(svc, m);
  const t = tally(m.shortlist, await voteCounts(svc.db, m.id), gone);
  const pool = t.leaders.length ? t.leaders : live.map((x) => x.entry.id);
  if (winner === undefined) {
    if (t.leaders.length === 1) return t.leaders[0];
    throw new Fail(400, 'pick-a-winner', undefined, { leaders: pool });
  }
  if (winner === 'none' && !t.leaders.length) return 'none';
  if (!pool.includes(winner)) throw new Fail(400, 'pick-a-winner', undefined, { leaders: pool });
  return winner;
}

async function revealFromEntries(svc, winner) {
  if (winner === 'none') return 'none';
  if (typeof winner !== 'string') throw bad();
  const e = (await entriesByIds(svc.db, [winner]))[0];
  if (!usable(e)) throw bad();
  if (!e.copy_id || !eligible(e)) throw new Fail(400, 'not-eligible'); // never crown a held, unchecked or copy-less photo
  return winner;
}

// The write that counts: refuses (409) if another call already moved the phase.
async function guarded(svc, m, allowed, fields) {
  if (!(await updateMomentIf(svc.db, m.id, allowed, fields))) throw new Fail(409, 'wrong-phase');
}

/* The photos of a vote: one or more real ones, one per phone. Held, unchecked or
   hidden photos stay off it unless the operator Showed them first (or is
   showing them now: `show`). */
async function shortlistRows(svc, ids, show = []) {
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > VOTE_MAX || new Set(ids).size !== ids.length) throw bad();
  if (!ids.every((id) => typeof id === 'string')) throw bad();
  const rows = await entriesByIds(svc.db, ids);
  if (rows.length !== ids.length || !rows.every(usable)) throw bad();
  if (!rows.every((e) => eligible(e) || show.includes(e.id))) throw new Fail(400, 'not-eligible');
  if (new Set(rows.map((e) => e.device)).size !== rows.length) throw new Fail(400, 'one-per-phone');
  return rows;
}

const CLEAR_BATCH = 6; // practice rows per call, to stay under the free plan's 50 D1 queries per request

const ACTIONS = {
  async screen({ svc, body }) {
    const mode = body.mode;
    if (mode === 'wall') {
      await putScreen(svc.db, 'wall');
      return 'Screen: wall';
    }
    if (mode === 'lanterns' || mode === 'lanterns-winner') {
      if (mode === 'lanterns-winner' && !(await getSettings(svc.db)).lanterns.champion) throw new Fail(409, 'wrong-phase');
      await putScreen(svc.db, mode);
      return 'Screen: ' + (mode === 'lanterns' ? 'lanterns leaderboard' : 'most lanterns winner');
    }
    if (mode !== 'shortlist' && mode !== 'winner') throw bad();
    const m = await momentOf(svc.db, body);
    await putScreen(svc.db, mode, m.id);
    return 'Screen: ' + mode + ' · ' + m.title;
  },

  async 'open-voting'({ svc, body }) {
    const m = await momentOf(svc.db, body);
    assertPhase(m, ['entries', 'closed']);
    const ids = body.shortlist;
    await shortlistRows(svc, ids);
    await guarded(svc, m, ['entries', 'closed'], { phase: 'voting', shortlist: ids });
    return 'Open voting: ' + m.title;
  },

  // Change a vote's photos while it stays open. `was` is the list the operator
  // was looking at; `show` names the hidden photos to put in front of guests.
  async 'edit-voting'({ svc, body }) {
    const m = await momentOf(svc.db, body);
    assertPhase(m, ['voting']);
    const { shortlist: ids, was, show = [] } = body;
    if (!Array.isArray(was) || !Array.isArray(show)) throw bad();
    const rows = await shortlistRows(svc, ids, show);
    const fresh = rows.filter((e) => !m.shortlist.includes(e.id));
    if (!fresh.every((e) => e.copy_id)) throw new Fail(400, 'not-eligible'); // nothing to show for it yet
    const unhide = rows.filter((e) => !eligible(e)).map((e) => e.id);
    if (!(await swapShortlist(svc.db, m.id, was, ids, unhide))) throw new Fail(409, 'wrong-phase');
    return 'Voting photos: ' + m.title + ' (' + fresh.length + ' added, ' + was.filter((id) => !ids.includes(id)).length + ' removed)';
  },

  async 'close-voting'({ svc, body }) {
    const m = await momentOf(svc.db, body);
    assertPhase(m, ['voting']);
    await guarded(svc, m, ['voting'], { phase: 'closed' });
    return 'Close voting: ' + m.title;
  },

  async reveal({ svc, body }) {
    const m = await momentOf(svc.db, body);
    assertPhase(m, ['entries', 'closed']);
    const winner = m.phase === 'closed' ? await revealFromClosed(svc, m, body.winner) : await revealFromEntries(svc, body.winner);
    await guarded(svc, m, ['entries', 'closed'], { phase: 'revealed', winner });
    await putScreen(svc.db, 'winner', m.id);
    return 'Reveal: ' + m.title;
  },

  // A row's photos on the big screen, for everyone to check.
  // After the wedding: a square on a saved card, and whether the winners follow.
  'lantern-mark': ({ svc, body }) => markSquare(svc, body),
  'lantern-winners': ({ svc, body }) => chooseWinners(svc, body),

  async 'lantern-check'({ svc, body }) {
    const s = await getSettings(svc.db);
    const { five } = await ranking(svc, s);
    const c = five.find((x) => x && !x.given && x.card === body.card);
    if (!c) throw new Fail(409, 'wrong-phase');
    await putSetting(svc.db, 'screen', JSON.stringify({ mode: 'lanterns-check', card: c.card, back: backOf(s.screen, five, svc.now()) }));
    return 'Screen: checking the row of ' + c.name;
  },

  async 'lantern-check-off'({ svc }) {
    const s = await getSettings(svc.db);
    const { five } = await ranking(svc, s);
    await putSetting(svc.db, 'screen', JSON.stringify(backOf(s.screen, five, svc.now())));
    return 'Screen: row check off';
  },

  // Prize handed over: that guest keeps their spot whatever happens to the photos.
  // If their row is on the big screen, it turns into "Winner number 2 of 5".
  async 'lantern-give'({ svc, body }) {
    const s = await getSettings(svc.db);
    const { five } = await ranking(svc, s);
    const i = five.findIndex((c) => c && c.card === body.card);
    if (i < 0 || five[i].given) throw new Fail(409, 'wrong-phase');
    const { card, device, name, rowAt } = five[i];
    s.lanterns.given.push({ card, device, name, rowAt, slot: i + 1 });
    await saveLanterns(svc.db, s.lanterns);
    if (s.screen.mode === 'lanterns-check' && s.screen.card === card) {
      await putSetting(svc.db, 'screen', JSON.stringify({ mode: 'lanterns-row', card, at: svc.now(), back: s.screen.back }));
    }
    return 'Lantern prize ' + (i + 1) + ' given: ' + name;
  },

  async 'lantern-ungive'({ svc, body }) {
    const { lanterns: g } = await getSettings(svc.db);
    const hit = g.given.find((x) => x.card === body.card);
    if (!hit) throw new Fail(409, 'wrong-phase');
    await saveLanterns(svc.db, { ...g, given: g.given.filter((x) => x !== hit) });
    return 'Lantern prize ' + hit.slot + ' undone: ' + hit.name;
  },

  async 'lantern-close'({ svc }) {
    const { lanterns: g } = await getSettings(svc.db);
    if (g.closedAt) throw new Fail(409, 'wrong-phase');
    await saveLanterns(svc.db, { ...g, closedAt: svc.now() });
    return 'Lanterns closed';
  },

  // Also undoes a reveal, for a slip.
  async 'lantern-reopen'({ svc }) {
    const s = await getSettings(svc.db);
    if (!s.lanterns.closedAt) throw new Fail(409, 'wrong-phase');
    await saveLanterns(svc.db, { ...s.lanterns, closedAt: null, champion: null });
    if (s.screen.mode === 'lanterns-winner') await putScreen(svc.db, 'lanterns');
    return 'Lanterns reopened';
  },

  // The coordinator's phone says who it is about to announce: if that has changed, refuse.
  async 'lantern-reveal'({ svc, body }) {
    const s = await getSettings(svc.db);
    if (!s.lanterns.closedAt || s.lanterns.champion) throw new Fail(409, 'wrong-phase');
    const top = (await ranking(svc, s)).most[0];
    if (!top || top.card !== body.card) throw new Fail(409, 'wrong-phase');
    await saveLanterns(svc.db, { ...s.lanterns, champion: { name: top.name, count: top.count } });
    await putScreen(svc.db, 'lanterns-winner');
    return 'Most lanterns: ' + top.name;
  },

  async hide({ svc, body }) {
    await setOperator(svc.db, (await entryOf(svc.db, body)).id, 'hidden');
    return 'Hide entry';
  },

  async show({ svc, body }) {
    await setOperator(svc.db, (await entryOf(svc.db, body)).id, 'shown');
    return 'Show entry';
  },

  async remove({ svc, body }) {
    const e = await entryOf(svc.db, body);
    if (!e.removed_at) await trashEntry(svc, e, svc.now());
    return 'Remove entry';
  },

  async settings({ svc, body }) {
    const said = [];
    if (body.contest !== undefined) {
      if (!['auto', 'open', 'closed'].includes(body.contest)) throw bad();
      await putSetting(svc.db, 'contest', body.contest);
      said.push('contest ' + body.contest);
    }
    if (body.skipCheck !== undefined) {
      if (typeof body.skipCheck !== 'boolean') throw bad();
      await putSetting(svc.db, 'skip_check', body.skipCheck ? '1' : '0');
      said.push('skip check ' + (body.skipCheck ? 'on' : 'off'));
    }
    return 'Settings: ' + (said.join(', ') || 'no change');
  },

  async 'practice-start'({ svc, env, body }) {
    const s = await getSettings(svc.db);
    if (s.practice) throw new Fail(409, 'wrong-phase');
    // Practice on the wedding day would put practice rows among real ones.
    if (body.force !== true && weddingDayUntil(env, svc.now())) throw new Fail(409, 'wedding-day');
    const moments = (await listMoments(svc.db)).map((m) => ({ id: m.id, phase: m.phase, shortlist: m.shortlist, winner: m.winner }));
    await putSetting(svc.db, 'snapshot', JSON.stringify({ moments, screen: s.screen, contest: s.contest, skipCheck: s.skipCheck, lanterns: s.lanterns }));
    await putSetting(svc.db, 'lanterns', '');
    await putSetting(svc.db, 'practice', '1');
    return 'Practice started';
  },

  // Works in bounded passes. A row goes only once its files are in the bin, so
  // a failed trash is retried by the next pass instead of being orphaned.
  async 'practice-clear'({ svc, out }) {
    const s = await getSettings(svc.db);
    if (!s.practice) throw new Fail(409, 'wrong-phase');
    const now = svc.now();
    for (const e of await practiceEntries(svc.db, CLEAR_BATCH)) {
      if ((await trashEntry(svc, e, now)).ok) await deleteEntry(svc.db, e.id);
    }
    const remaining = (await practiceEntries(svc.db)).length;
    if (remaining) {
      out.clearing = { remaining };
      return 'Practice clearing: ' + remaining + ' left';
    }
    await deletePractice(svc.db); // practice votes on real entries

    let snap = null;
    try { snap = JSON.parse(s.snapshot); } catch { /* no snapshot: reset below */ }
    const saved = new Map(((snap && snap.moments) || []).map((m) => [m.id, m]));
    for (const m of await listMoments(svc.db)) {
      const was = saved.get(m.id) || {};
      await updateMoment(svc.db, m.id, { phase: was.phase || 'entries', shortlist: was.shortlist || [], winner: was.winner ?? null });
    }
    await putSetting(svc.db, 'screen', JSON.stringify((snap && snap.screen) || { mode: 'wall' }));
    // Switches changed during practice (say, contest closed) go back as they were.
    if (snap && ['auto', 'open', 'closed'].includes(snap.contest)) await putSetting(svc.db, 'contest', snap.contest);
    if (snap && typeof snap.skipCheck === 'boolean') await putSetting(svc.db, 'skip_check', snap.skipCheck ? '1' : '0');
    await putSetting(svc.db, 'lanterns', snap && snap.lanterns ? JSON.stringify(snap.lanterns) : '');
    await putSetting(svc.db, 'practice', '0');
    await putSetting(svc.db, 'snapshot', '');
    return 'Practice cleared';
  },

  // Back to a clean start after a test: every photo to the Drive bin, moments,
  // votes, log and switches reset. Bounded passes, like practice-clear; a real
  // entry counts as done once marked removed (as with Remove), a practice row
  // once its files are binned. Never on the wedding day, force or not.
  async 'reset-all'({ svc, env, out }) {
    const now = svc.now();
    if (weddingDayUntil(env, now)) throw new Fail(409, 'wedding-day');
    for (const e of await resetEntries(svc.db, CLEAR_BATCH)) {
      const { ok } = await trashEntry(svc, e, now);
      if (e.practice && ok) await deleteEntry(svc.db, e.id);
    }
    const remaining = (await resetEntries(svc.db)).length;
    if (remaining) {
      out.resetting = { remaining };
      return 'Reset: ' + remaining + ' photos left';
    }
    await resetContest(svc.db);
    return 'Reset everything';
  },
};

export async function act(request, env, svc, origin) {
  let body;
  try { body = await request.json(); } catch { throw bad(); }
  if (!body || typeof body !== 'object') throw bad();
  const fn = Object.hasOwn(ACTIONS, body.action) ? ACTIONS[body.action] : null;
  if (!fn) throw bad();
  const out = {}; // extra fields for the reply (practice-clear's `clearing`)
  const what = await fn({ svc, env, body, out });
  await addLog(svc.db, clean(body.by, 30) || 'someone', what, svc.now());
  return { ...(await state(env, svc, origin)), ...out };
}
