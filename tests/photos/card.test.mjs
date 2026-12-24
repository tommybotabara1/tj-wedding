import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SIZE, FREE, PROMPTS, MIX, promptOf, nameKey, seedOf, cardFor, cardNo, LINES, lineState, cardFileName,
} from '../../docs/photos/lib/card.js';

test('prompt ids are unique and labels are short enough for a square', () => {
  const ids = PROMPTS.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(PROMPTS.length >= SIZE * SIZE - 1);
  PROMPTS.forEach((p) => {
    assert.ok(p.label.length <= 17, p.label);
    assert.ok(p.ask.length > 0);
    assert.notEqual(p.id, FREE);
    assert.ok(p.group in MIX, p.id);
    // a long word needs a soft hyphen, or it breaks anywhere in a small square
    p.label.split(' ').forEach((w) => assert.ok(w.length <= 8 || /[\u00AD-]/.test(w), w));
  });
});

test('a card has 24 different prompts and the free square in the middle', () => {
  const card = cardFor('Maria Santos');
  assert.equal(card.length, 25);
  assert.equal(card[12], FREE);
  const rest = card.filter((id) => id !== FREE);
  assert.equal(new Set(rest).size, 24);
  rest.forEach((id) => assert.ok(promptOf(id), id));
});

test('every card deals the same mix, 20 of 24 squares about Tommy and Jeyan', () => {
  assert.equal(Object.values(MIX).reduce((x, y) => x + y, 0), SIZE * SIZE - 1);
  assert.equal(SIZE * SIZE - 1 - MIX.event, 20);
  ['Maria Santos', 'Jose Rizal', 'Ana', 'Kuya AJ', 'Guest 41'].forEach((n) => {
    const groups = cardFor(n).filter((id) => id !== FREE).map((id) => promptOf(id).group);
    Object.keys(MIX).forEach((g) => assert.equal(groups.filter((x) => x === g).length, MIX[g], n + ' ' + g));
  });
  // each group has enough prompts for the cards to differ
  Object.keys(MIX).forEach((g) => assert.ok(PROMPTS.filter((p) => p.group === g).length >= MIX[g] * 2, g));
});

test('no special numbers or performances on the cards', () => {
  const text = PROMPTS.map((p) => p.label + ' ' + p.ask).join(' ').toLowerCase();
  ['soaring with tj', 'defying gravity', 'flute', 'botabara', 'special number'].forEach((w) => assert.ok(!text.includes(w), w));
});

test('the same name always gets the same card, whatever the spacing or capitals', () => {
  assert.deepEqual(cardFor('Maria Santos'), cardFor('  maria   SANTOS '));
  assert.equal(nameKey(' Maria  Santos '), 'maria santos');
  assert.equal(seedOf('Maria Santos'), seedOf('maria santos'));
});

test('different guests get different cards', () => {
  const names = ['Maria Santos', 'Jose Rizal', 'Ana', 'Ben', 'Tita Baby', 'Kuya AJ', 'Rose Ann', 'Lola Nena'];
  const cards = names.map((n) => cardFor(n).join(','));
  assert.equal(new Set(cards).size, names.length);
});

test('cards spread across the whole prompt list', () => {
  const seen = new Set();
  for (let i = 0; i < 60; i++) cardFor('Guest ' + i).forEach((id) => seen.add(id));
  assert.equal(seen.size, PROMPTS.length + 1); // every prompt, plus free
});

test('card numbers are four digits', () => {
  [0, 1, 8999, 9000, 4294967295].forEach((s) => {
    const n = cardNo(s);
    assert.ok(n >= 1000 && n <= 9999, String(n));
  });
});

test('12 lines: 5 rows, 5 columns, 2 diagonals', () => {
  assert.equal(LINES.length, 12);
  assert.deepEqual(LINES[0], [0, 1, 2, 3, 4]);
  assert.deepEqual(LINES[5], [0, 5, 10, 15, 20]);
  assert.deepEqual(LINES[10], [0, 6, 12, 18, 24]);
  assert.deepEqual(LINES[11], [4, 8, 12, 16, 20]);
});

test('lineState: nothing filled means no line, the free square still counts', () => {
  const s = lineState([]);
  assert.equal(s.lines.length, 0);
  assert.equal(s.count, 1);
  assert.equal(s.full, false);
});

test('lineState: the middle row needs only four photos', () => {
  const s = lineState([10, 11, 13, 14]);
  assert.equal(s.lines.length, 1);
  assert.deepEqual(s.lines[0], [10, 11, 12, 13, 14]);
});

test('lineState: a column and a diagonal at once', () => {
  const s = lineState(new Set([0, 5, 10, 15, 20, 6, 18, 24]));
  assert.equal(s.lines.length, 2);
});

test('lineState: a full card', () => {
  const all = [...Array(25).keys()].filter((i) => i !== 12);
  const s = lineState(all);
  assert.equal(s.full, true);
  assert.equal(s.lines.length, 12);
});

test('cardFileName names the square and keeps the original extension', () => {
  assert.equal(cardFileName(promptOf('cake'), 'IMG_1234.jpg'), 'Light the Lanterns - Cake slicing - IMG_1234.jpg');
  const long = cardFileName(promptOf('cake'), 'x'.repeat(200) + '.mov');
  assert.ok(long.length <= 120);
  assert.ok(long.endsWith('.mov'));
  assert.equal(cardFileName(null, ''), 'Light the Lanterns - Square - photo');
  assert.equal(cardFileName(promptOf('entourage'), 'a.jpg'), 'Light the Lanterns - Entourage - a.jpg');
});

test('a phone with a lit row is told its place, and never promised a prize it has not won', async () => {
  const { placeMessage } = await import('../../docs/photos/lib/card.js');
  const p = (o) => ({ open: true, closed: false, place: null, given: false, other: null, left: 0, ...o });
  assert.match(placeMessage(p({ place: 3 }), '7:05 PM').title, /number 3!/);
  assert.match(placeMessage(p({ place: 3 }), '7:05 PM').text, /7:05 PM.*claim your prize/);
  assert.match(placeMessage(p({ place: 3, given: true }), 'x').text, /has been given/);
  assert.match(placeMessage(p({ place: 1, other: 'Ana' }), 'x').text, /number 1 as Ana/);
  assert.match(placeMessage(p(), 'x').text, /five prizes are taken/);
  assert.match(placeMessage(p({ closed: true }), 'x').text, /has closed/);
  assert.match(placeMessage(p({ open: false, left: 5 }), 'x').text, /December 27/);
  assert.match(placeMessage(null, '7:05 PM').text, /7:05 PM.*coordinator/);
});
