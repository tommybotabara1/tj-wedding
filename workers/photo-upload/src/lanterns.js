/* Light the Lanterns: who lit a row first and who lit the most, worked out from
   the photos that reached us. rank() is pure; the rest reads and shapes it. */

import { nameKey, LINES, SIZE } from '../../../docs/photos/lib/card.js';
import { Fail, clean } from './http.js';
import { lanternEntries, getSettings } from './store.js';
import { opensAt } from './contest.js';

const CENTER = Math.floor((SIZE * SIZE) / 2);
export const PRIZES = 5;
export const LANTERNS = SIZE * SIZE - 1;
export const WINNER_MS = 15_000; // how long "Winner number 2 of 5" stays up

// A square index the card page may send, or null. The free centre is never sent.
export function squareOf(v) {
  return Number.isInteger(v) && v >= 0 && v < SIZE * SIZE && v !== CENTER ? v : null;
}

/* Whether the game takes photos: from the opening time on, or in practice. The
   photo contest's own Closed switch doesn't stop it. */
export function gameOpen(settings, now, env) {
  return settings.practice || settings.contest === 'open' || now >= Date.parse(opensAt(env));
}

export const cardId = (device, guest) => device + '|' + nameKey(guest);

/* rows: {id, device, guest, square, done_at}, oldest first.
   → every card, in no special order: [{card, device, name, count, at, rowAt, line}],
     line: the squares of the row that was finished first, without the free one */
export function standings(rows, closedAt) {
  const cards = new Map();
  for (const r of rows) {
    if (closedAt && r.done_at > closedAt) continue;
    const id = cardId(r.device, r.guest);
    let c = cards.get(id);
    if (!c) cards.set(id, c = { card: id, device: r.device, name: r.guest, lit: new Map() });
    // A square counts from its earliest photo: swapping the picture later costs nothing.
    if (!c.lit.has(r.square)) c.lit.set(r.square, r.done_at);
  }
  return [...cards.values()].map((c) => {
    const when = (i) => (i === CENTER ? 0 : c.lit.has(i) ? c.lit.get(i) : Infinity);
    const ends = LINES.map((line) => Math.max(...line.map(when)));
    const rowAt = Math.min(...ends);
    const line = rowAt === Infinity ? null : LINES[ends.indexOf(rowAt)].filter((i) => i !== CENTER);
    return {
      card: c.card, device: c.device, name: c.name, count: c.lit.size,
      at: Math.max(...c.lit.values()), rowAt: rowAt === Infinity ? null : rowAt, line,
    };
  });
}

/* rows: as above. game: settings.lanterns, {closedAt, given: [{card, device, name, rowAt, slot}], champion}
   → {five: [5 slots, each null or {card, device, name, rowAt, line, count, given}],
      most: [{card, device, name, count, at}], best first, first-five phones left out} */
export function rank(rows, game) {
  const all = standings(rows, game.closedAt);
  const byId = (a, b) => (a.card < b.card ? -1 : a.card > b.card ? 1 : 0);

  // One phone, one prize: only its best card is kept.
  const perPhone = (list, taken) => list.filter((c) => !taken.has(c.device) && taken.add(c.device));

  const five = Array(PRIZES).fill(null);
  const winners = new Set();
  for (const g of game.given) {
    const now = all.find((c) => c.card === g.card);
    five[g.slot - 1] = { card: g.card, device: g.device, name: g.name, rowAt: g.rowAt, line: now ? now.line : null, count: now ? now.count : 0, given: true };
    winners.add(g.device);
  }
  const rowed = perPhone(all.filter((c) => c.rowAt !== null).sort((a, b) => a.rowAt - b.rowAt || byId(a, b)), new Set(winners));
  for (let i = 0; i < PRIZES; i++) {
    if (five[i] || !rowed.length) continue;
    const { at, ...c } = rowed.shift();
    five[i] = { ...c, given: false };
    winners.add(c.device);
  }

  const most = perPhone(all.sort((a, b) => b.count - a.count || a.at - b.at || byId(a, b)), new Set(winners))
    .map(({ rowAt, line, ...c }) => c);
  return { five, most };
}

export async function ranking(svc, settings) {
  return rank(await lanternEntries(svc.db, settings.practice), settings.lanterns);
}

/* What is really on the big screen. A row being checked ('lanterns-check') ends
   by itself once its row goes dark or its prize is given, and "Winner number 2"
   ('lanterns-row') after WINNER_MS; both go back to whatever was up before. */
export function screenNow(screen, five, now) {
  const has = (given) => five.some((c) => c && c.card === screen.card && c.given === given);
  if (screen.mode === 'lanterns-check' && !has(false)) return screen.back || { mode: 'wall' };
  if (screen.mode === 'lanterns-row' && (now - screen.at >= WINNER_MS || !has(true))) return screen.back || { mode: 'wall' };
  return screen;
}

/* What the LED wall gets: names and numbers only. Once the game is closed the
   counts stay out of the reply altogether until the reveal. */
export function board(settings, { five, most }) {
  const g = settings.lanterns;
  return {
    total: LANTERNS,
    closed: !!g.closedAt,
    five: five.map((c) => c && { name: c.name, rowAt: c.rowAt }),
    most: g.closedAt ? [] : most.slice(0, 5).map((c) => ({ name: c.name, count: c.count })),
    champion: g.champion,
  };
}

/* A phone asks where its card stands: POST /lanterns {device, guest}. */
export async function myPlace(request, env, svc) {
  let body;
  try { body = await request.json(); } catch { throw new Fail(400, 'bad-request'); }
  const device = clean(body && body.device, 40);
  const guest = clean(body && body.guest, 60);
  if (!device || !guest) throw new Fail(400, 'bad-request');
  const settings = await getSettings(svc.db);
  const { five } = await ranking(svc, settings);
  const i = five.findIndex((c) => c && c.device === device);
  const hit = i < 0 ? null : five[i];
  return {
    open: gameOpen(settings, svc.now(), env),
    closed: !!settings.lanterns.closedAt,
    place: hit ? i + 1 : null,
    rowAt: hit ? hit.rowAt : null,
    given: !!hit && hit.given,
    // This phone's prize went to a card under another name.
    other: hit && hit.card !== cardId(device, guest) ? hit.name : null,
    left: five.filter((c) => !c).length,
  };
}
