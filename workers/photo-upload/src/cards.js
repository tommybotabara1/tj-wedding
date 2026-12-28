/* The Lanterns tab after the wedding: every card with its photos, marking a
   square correct or wrong, and what that would do to the saved winners. */

import { cardFor, promptOf, nameKey, FREE } from '../../../docs/photos/lib/card.js';
import { Fail } from './http.js';
import { onWall } from './contest.js';
import { finalCards, toItem } from './public.js';
import { rank, LANTERNS } from './lanterns.js';
import { getSettings, getResults, editResults, entriesByIds } from './store.js';

const bad = () => new Fail(400, 'bad-request');
const plain = (label) => label.replace(/\u00AD/g, '');
const missSet = (results) => new Set(results.misses || []);

// {count, wrong} of one card: a square with no good photo is wrong.
function line(c, misses) {
  const sent = new Set(c.rows.map((r) => r.square));
  return { id: c.id, name: c.name, count: c.count, wrong: sent.size - new Set(c.rows.filter((r) => !misses.has(r.id)).map((r) => r.square)).size, prize: c.prize };
}

/* The winners the cards point to now, if they aren't the saved ones:
   {key, kept: the operator already said to keep the saved ones, now, next} or null. */
export function winnersOf(results, cards) {
  const misses = missSet(results);
  const rows = cards.flatMap((c) => c.rows).filter((r) => !misses.has(r.id)).sort((a, b) => a.done_at - b.done_at || (a.id < b.id ? -1 : 1));
  const { five, most } = rank(rows, { closedAt: null, given: [], champion: null });
  if (!most.length) return null;
  const say = (c) => (results.names || {})[c.name] ?? c.name;
  const next = {
    most: { name: say(most[0]), count: most[0].count, total: LANTERNS },
    five: five.filter(Boolean).map((c) => ({ name: say(c), rowAt: c.rowAt })),
  };
  const key = (w) => JSON.stringify([w.most, ...w.five].map((x) => nameKey(x.name)));
  if (key(next) === key(results.lanterns)) return null;
  return { key: key(next), kept: key(next) === results.kept, now: results.lanterns, next };
}

/* POST /admin/cards {}   → {cards: [{id, name, count, wrong, prize}], winners}
   POST /admin/cards {id} → {card, squares: 25 of {free} | {label, ask, sent, ok, photo, ready, shown}}
   photo is the newest one sent for the square, even one guests can't see. */
export async function adminCards(request, env, svc, origin) {
  let body;
  try { body = await request.json(); } catch { throw bad(); }
  if (!body || typeof body !== 'object') throw bad();
  const results = await getResults(svc.db);
  const cards = await finalCards(svc, results);
  if (body.id === undefined) return { cards: cards.map((c) => line(c, missSet(results))), winners: cards.length ? winnersOf(results, cards) : null };
  const card = cards.find((c) => c.id === body.id);
  if (!card) throw new Fail(404, 'not-found');
  const misses = missSet(results);
  const settings = await getSettings(svc.db);
  const entries = new Map((await entriesByIds(svc.db, card.rows.map((r) => r.id))).map((e) => [e.id, e]));
  const squares = await Promise.all(cardFor(card.rows[0].guest).map(async (id, i) => {
    if (id === FREE) return { free: true };
    const { label, ask } = promptOf(id);
    const sent = card.rows.filter((r) => r.square === i);
    const all = sent.map((r) => entries.get(r.id)).filter(Boolean);
    // The one guests see, so both look at the same picture; else the newest.
    const e = all.filter((x) => onWall(x, settings)).pop() || all.pop();
    return {
      label: plain(label), ask, sent: sent.length > 0, ok: sent.some((r) => !misses.has(r.id)),
      photo: e ? await toItem({ ...e, guest: card.name }, null, origin, env, svc.now()) : null,
      ready: !!(e && e.copy_id), shown: !!e && onWall(e, settings),
    };
  }));
  return { card: line(card, misses), squares };
}

/* Marks a card's square, all its photos together. The saved winners stay as
   they are; only their own numbers follow the cards. */
export async function markSquare(svc, body) {
  if (typeof body.entry !== 'string' || typeof body.ok !== 'boolean') throw bad();
  let said;
  await editResults(svc.db, async (results) => {
    const card = (await finalCards(svc, results)).find((c) => c.rows.some((r) => r.id === body.entry));
    if (!card) throw new Fail(404, 'no-entry');
    const { square } = card.rows.find((r) => r.id === body.entry);
    const misses = missSet(results);
    for (const r of card.rows) if (r.square === square) misses[body.ok ? 'delete' : 'add'](r.id);
    const next = { ...results, misses: [...misses] };
    const now = await finalCards(svc, next);
    const most = now.find((c) => c.prize === 'most');
    next.lanterns = {
      most: { ...results.lanterns.most, count: most ? most.count : results.lanterns.most.count },
      five: results.lanterns.five.map((w, i) => ({ ...w, rowAt: (now.find((c) => c.prize === i + 1) || {}).rowAt ?? w.rowAt })),
    };
    said = card.name + ', ' + plain(promptOf(cardFor(card.rows[0].guest)[square]).label);
    return next;
  });
  return 'Lantern ' + (body.ok ? 'correct: ' : 'wrong: ') + said;
}

// The answer to "your changes affect the winners". key: the ones the operator was shown.
export async function chooseWinners(svc, body) {
  if (typeof body.key !== 'string' || typeof body.use !== 'boolean') throw bad();
  await editResults(svc.db, async (results) => {
    const w = winnersOf(results, await finalCards(svc, results));
    if (!w || w.key !== body.key) throw new Fail(409, 'changed');
    return body.use ? { ...results, lanterns: w.next, kept: null } : { ...results, kept: w.key };
  });
  return body.use ? 'New lantern winners saved' : 'Lantern winners kept';
}
