/* Every database read and write for the contest. Each function takes the D1
   database first. Rows come back as plain snake_case objects, except moments
   (shortlist parsed into an array) and settings (the camelCase shape). */

export const DEFAULT_SETTINGS = {
  contest: 'auto',
  screen: '{"mode":"wall"}',
  skip_check: '0',
  practice: '0',
  snapshot: '',
  gemini_ok: '',
  gemini_err: '',
  lanterns: '',
  results: '',
};

const ENTRY_COLUMNS = [
  'id', 'device', 'guest', 'moment', 'kind', 'mime', 'size', 'session_key', 'drive_id', 'copy_id',
  'token_hash', 'check_state', 'check_tries', 'copy_tries', 'fit', 'quality', 'note', 'operator',
  'removed_at', 'practice', 'created_at', 'square', 'done_at',
];

const run = (db, sql, ...args) => db.prepare(sql).bind(...args).run();
const all = async (db, sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
const one = (db, sql, ...args) => db.prepare(sql).bind(...args).first();

/* ---------- settings ---------- */

function num(v) {
  const n = Number(v);
  return v === '' || v == null || !Number.isFinite(n) ? null : n;
}

function parseScreen(raw) {
  try {
    const s = JSON.parse(raw);
    if (s && typeof s.mode === 'string') return s;
  } catch { /* fall through */ }
  return { mode: 'wall' };
}

// Light the Lanterns: when it closed, who has their prize, and the revealed winner.
export function parseLanterns(raw) {
  let v = null;
  try { v = JSON.parse(raw); } catch { /* not set yet */ }
  v = v && typeof v === 'object' ? v : {};
  return { closedAt: v.closedAt || null, given: Array.isArray(v.given) ? v.given : [], champion: v.champion || null };
}

export async function getSettings(db) {
  const rows = await all(db, 'SELECT key, value FROM settings');
  const s = { ...DEFAULT_SETTINGS };
  for (const r of rows) s[r.key] = r.value;
  return {
    contest: s.contest,
    screen: parseScreen(s.screen),
    skipCheck: s.skip_check === '1',
    practice: s.practice === '1',
    snapshot: s.snapshot,
    geminiOk: num(s.gemini_ok),
    geminiErr: num(s.gemini_err),
    lanterns: parseLanterns(s.lanterns),
  };
}

/* The final results on the gallery page, or null. Set once after the wedding
   (one SQL insert, not in git), and kept here because the repo is public:
   {top: {momentId: [entry ids]}, lanterns: {most: {name, count, total}, five: [{name, rowAt}]},
    names: {name as typed: name as shown}} */
export async function getResults(db) {
  const row = await one(db, "SELECT value FROM settings WHERE key = 'results'");
  try { return JSON.parse(row.value) || null; } catch { return null; }
}

/* Changes the final results: fn(results) → the new ones. Written only if nobody
   else changed them meanwhile; otherwise fn runs again on what is there now. */
export async function editResults(db, fn) {
  for (let i = 0; i < 5; i++) {
    const row = await one(db, "SELECT value FROM settings WHERE key = 'results'");
    let results = null;
    try { results = JSON.parse(row.value); } catch { /* none saved */ }
    const next = JSON.stringify(await fn(results));
    const r = await db.prepare("UPDATE settings SET value = ? WHERE key = 'results' AND value = ?").bind(next, row ? row.value : '').run();
    if (r.meta.changes > 0) return;
  }
  throw new Error('results-busy');
}

export async function putSetting(db, key, value) {
  await run(db, 'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, String(value));
}

/* One Gemini check out of the day's allowance: true if it fits under cap, and
   counts it; false once the day (UTC) has used them all. A single statement, so
   two checks at once can't both take the last one. */
export async function takeGeminiSlot(db, day, cap) {
  if (!(cap > 0)) return false;
  const row = await one(
    db,
    `INSERT INTO settings (key, value) VALUES (?, '1')
     ON CONFLICT(key) DO UPDATE SET value = CAST(value AS INTEGER) + 1
       WHERE CAST(value AS INTEGER) < ?
     RETURNING value`,
    'gemini_count:' + day, cap,
  );
  return Boolean(row);
}

/* ---------- moments ---------- */

function momentRow(r) {
  if (!r) return null;
  let shortlist = [];
  try { shortlist = JSON.parse(r.shortlist); } catch { /* keep [] */ }
  return { ...r, shortlist: Array.isArray(shortlist) ? shortlist : [] };
}

export async function listMoments(db) {
  return (await all(db, 'SELECT * FROM moments ORDER BY sort')).map(momentRow);
}

export async function getMoment(db, id) {
  return momentRow(await one(db, 'SELECT * FROM moments WHERE id = ?', id));
}

function momentSets({ phase, shortlist, winner }) {
  const sets = [];
  const args = [];
  if (phase !== undefined) { sets.push('phase = ?'); args.push(phase); }
  if (shortlist !== undefined) { sets.push('shortlist = ?'); args.push(JSON.stringify(shortlist)); }
  if (winner !== undefined) { sets.push('winner = ?'); args.push(winner); }
  return { sets, args };
}

export async function updateMoment(db, id, fields = {}) {
  const { sets, args } = momentSets(fields);
  if (!sets.length) return;
  await run(db, 'UPDATE moments SET ' + sets.join(', ') + ' WHERE id = ?', ...args, id);
}

// Compare-and-set: writes only while the moment is still in one of `allowed`
// phases. Returns true if it wrote, false if another call got there first.
export async function updateMomentIf(db, id, allowed, fields) {
  const { sets, args } = momentSets(fields);
  const r = await run(
    db,
    'UPDATE moments SET ' + sets.join(', ') + ' WHERE id = ? AND phase IN (' + allowed.map(() => '?').join(', ') + ')',
    ...args, id, ...allowed,
  );
  return r.meta.changes > 0;
}

// Swaps the photos of a vote that stays open: writes only while the list is
// still `was`. The photos in `show` go up for guests in the same batch, and
// only if the swap went through. Returns true if it wrote.
export async function swapShortlist(db, id, was, next, show) {
  const to = JSON.stringify(next);
  const [r] = await db.batch([
    db.prepare("UPDATE moments SET shortlist = ? WHERE id = ? AND phase = 'voting' AND json(shortlist) = json(?)")
      .bind(to, id, JSON.stringify(was)),
    ...show.map((e) => db.prepare("UPDATE entries SET operator = 'shown' WHERE id = ? AND changes() > 0").bind(e)),
  ]);
  return r.meta.changes > 0;
}

/* ---------- entries ---------- */

export async function createEntry(db, row) {
  const cols = ENTRY_COLUMNS.filter((c) => row[c] !== undefined);
  await run(
    db,
    'INSERT INTO entries (' + cols.join(', ') + ') VALUES (' + cols.map(() => '?').join(', ') + ')',
    ...cols.map((c) => row[c]),
  );
}

export function getEntry(db, id) {
  return one(db, 'SELECT * FROM entries WHERE id = ?', id);
}

export async function entriesByIds(db, ids) {
  if (!ids.length) return [];
  return all(db, 'SELECT * FROM entries WHERE id IN (' + ids.map(() => '?').join(', ') + ')', ...ids);
}

// Records the Drive id of a finished original; null when no entry has that session key.
// done_at keeps the first time: a phone may ask about a finished upload again.
export async function attachOriginal(db, sessionKey, driveId, now) {
  return one(db, 'UPDATE entries SET drive_id = ?, done_at = COALESCE(done_at, ?) WHERE session_key = ? RETURNING *', driveId, now ?? null, sessionKey);
}

// Every photo that lights a square, oldest first (practice ones only during practice).
export function lanternEntries(db, practice) {
  return all(
    db,
    `SELECT id, device, guest, square, done_at FROM entries INDEXED BY entries_lanterns
     WHERE practice = ? AND square IS NOT NULL AND done_at IS NOT NULL AND removed_at IS NULL
     ORDER BY done_at, id`,
    practice ? 1 : 0,
  );
}

export async function setCopy(db, id, copyId) {
  await run(db, 'UPDATE entries SET copy_id = ? WHERE id = ?', copyId, id);
}

export async function setCheck(db, id, { state, fit, quality, note }) {
  await run(
    db,
    'UPDATE entries SET check_state = ?, fit = ?, quality = ?, note = ? WHERE id = ?',
    state, fit ?? null, quality ?? null, note ?? null, id,
  );
}

export async function bumpTries(db, id, column) {
  if (column !== 'check_tries' && column !== 'copy_tries') throw new Error('bad column ' + column);
  await run(db, 'UPDATE entries SET ' + column + ' = ' + column + ' + 1 WHERE id = ?', id);
}

export async function markRemoved(db, id, now) {
  await db.batch([
    db.prepare('UPDATE entries SET removed_at = ? WHERE id = ?').bind(now, id),
    db.prepare('DELETE FROM votes WHERE entry = ?').bind(id),
  ]);
}

export async function setOperator(db, id, value) {
  await run(db, 'UPDATE entries SET operator = ? WHERE id = ?', value, id);
}

export function recentEntries(db, limit) {
  return all(
    db,
    'SELECT * FROM entries WHERE removed_at IS NULL AND drive_id IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT ?',
    limit,
  );
}

// What the operator hid, newest first. Its own query, so one hidden early in
// the night is still found after hundreds of newer uploads.
export function hiddenEntries(db) {
  return all(
    db,
    "SELECT * FROM entries WHERE removed_at IS NULL AND drive_id IS NOT NULL AND operator = 'hidden' ORDER BY created_at DESC, id DESC",
  );
}

// What the operator put in front of guests by hand, newest first.
export function shownEntries(db) {
  return all(
    db,
    "SELECT * FROM entries WHERE removed_at IS NULL AND drive_id IS NOT NULL AND operator = 'shown' ORDER BY created_at DESC, id DESC LIMIT 100",
  );
}

// What the photo check kept from guests and the operator hasn't decided on:
// held, failed, or still unchecked since `before`. Newest first, however old.
export function waitingEntries(db, before) {
  return all(
    db,
    `SELECT * FROM entries WHERE removed_at IS NULL AND drive_id IS NOT NULL AND operator IS NULL
       AND (check_state IN ('held', 'error') OR (check_state = 'pending' AND created_at < ?))
     ORDER BY created_at DESC, id DESC`,
    before,
  );
}

// A moment's best-scored sent entries (not removed, original landed), the
// operator's candidates for a shortlist. Capped: a busy moment has hundreds.
export function momentEntries(db, momentId, limit = 60) {
  return all(
    db,
    `SELECT * FROM entries WHERE moment = ? AND removed_at IS NULL AND drive_id IS NOT NULL
     ORDER BY COALESCE(fit, 0) + COALESCE(quality, 0) DESC, created_at, id LIMIT ?`,
    momentId, limit,
  );
}

// {momentId: n} of entries that count as sent for a moment: not removed, original landed.
export async function momentEntryCounts(db) {
  const rows = await all(db, 'SELECT moment, COUNT(*) AS n FROM entries WHERE moment IS NOT NULL AND removed_at IS NULL AND drive_id IS NOT NULL GROUP BY moment');
  return Object.fromEntries(rows.map((r) => [r.moment, r.n]));
}

export function pendingChecks(db, before, limit) {
  return all(
    db,
    // INDEXED BY: SQLite's planner otherwise prefers entries_removed_created and
    // walks every live row each minute (0002's partial index is only used if named).
    `SELECT * FROM entries INDEXED BY entries_to_check
     WHERE copy_id IS NOT NULL AND removed_at IS NULL
       AND check_state IN ('pending', 'error') AND check_tries < 3 AND created_at < ?
     ORDER BY created_at LIMIT ?`,
    before, limit,
  );
}

// Entries still without a small copy. Each failed try waits longer: 2, 6, then 15 minutes.
export function missingCopies(db, now, limit) {
  return all(
    db,
    `SELECT * FROM entries INDEXED BY entries_need_copy
     WHERE drive_id IS NOT NULL AND copy_id IS NULL AND removed_at IS NULL
       AND copy_tries < 3
       AND created_at < ? - CASE copy_tries WHEN 0 THEN 120000 WHEN 1 THEN 360000 ELSE 900000 END
     ORDER BY created_at LIMIT ?`,
    now, limit,
  );
}

export function practiceEntries(db, limit = -1) {
  return all(db, 'SELECT * FROM entries WHERE practice = 1 ORDER BY created_at, id LIMIT ?', limit);
}

// One entry and its votes, gone in a single batch.
export async function deleteEntry(db, id) {
  await db.batch([
    db.prepare('DELETE FROM votes WHERE entry = ?').bind(id),
    db.prepare('DELETE FROM entries WHERE id = ?').bind(id),
  ]);
}

export async function deletePractice(db) {
  await db.batch([
    db.prepare('DELETE FROM votes WHERE practice = 1 OR entry IN (SELECT id FROM entries WHERE practice = 1)'),
    db.prepare('DELETE FROM entries WHERE practice = 1'),
  ]);
}

// What "Reset everything" still has to bin: every live entry, and practice rows not yet deleted.
export function resetEntries(db, limit = -1) {
  return all(db, 'SELECT * FROM entries WHERE removed_at IS NULL OR practice = 1 ORDER BY created_at, id LIMIT ?', limit);
}

// The rest of "Reset everything", in one batch: moments, votes, log and switches back to a clean start.
export async function resetContest(db) {
  const set = (key, value) => db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, value);
  await db.batch([
    db.prepare("UPDATE moments SET phase = 'entries', shortlist = '[]', winner = NULL"),
    db.prepare('DELETE FROM votes'),
    db.prepare('DELETE FROM log'),
    set('screen', JSON.stringify({ mode: 'wall' })),
    set('contest', 'auto'),
    set('skip_check', '0'),
    set('practice', '0'),
    set('snapshot', ''),
    set('lanterns', ''),
    set('results', ''),
  ]);
}

/* ---------- votes ---------- */

export async function castVote(db, { moment, device, entry, practice, now }) {
  await run(
    db,
    `INSERT INTO votes (moment, device, entry, practice, at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(moment, device) DO UPDATE SET entry = excluded.entry, practice = excluded.practice, at = excluded.at`,
    moment, device, entry, practice ? 1 : 0, now,
  );
}

export function voteCounts(db, moment) {
  return all(db, 'SELECT entry, COUNT(*) AS n FROM votes WHERE moment = ? GROUP BY entry ORDER BY entry', moment);
}

export async function myVotes(db, device) {
  const out = {};
  for (const r of await all(db, 'SELECT moment, entry FROM votes WHERE device = ?', device)) out[r.moment] = r.entry;
  return out;
}

/* ---------- log ---------- */

export async function addLog(db, by, what, now) {
  await run(db, 'INSERT INTO log (at, by, what) VALUES (?, ?, ?)', now, by, what);
}

export function recentLog(db, n) {
  return all(db, 'SELECT at, by, what FROM log ORDER BY at DESC, rowid DESC LIMIT ?', n);
}
