import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SIZE, FREE, PROMPTS, MIX, promptOf, nameKey, seedOf, cardFor, cardNo, LINES, bingoState, bingoFileName,
} from '../../docs/photos/lib/bingo.js';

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

test('every card is mostly Tommy and Jeyan: 18 of them, 6 other highlights', () => {
  assert.equal(MIX.tj + MIX.event, SIZE * SIZE - 1);
  ['Maria Santos', 'Jose Rizal', 'Ana', 'Kuya AJ', 'Guest 41'].forEach((n) => {
    const groups = cardFor(n).filter((id) => id !== FREE).map((id) => promptOf(id).group);
    assert.equal(groups.filter((g) => g === 'tj').length, MIX.tj, n);
    assert.equal(groups.filter((g) => g === 'event').length, MIX.event, n);
  });
  // and each group has enough prompts for the cards to differ
  assert.ok(PROMPTS.filter((p) => p.group === 'tj').length > MIX.tj + 10);
  assert.ok(PROMPTS.filter((p) => p.group === 'event').length > MIX.event + 3);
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

test('bingoState: nothing filled means no line, the free square still counts', () => {
  const s = bingoState([]);
  assert.equal(s.lines.length, 0);
  assert.equal(s.count, 1);
  assert.equal(s.full, false);
});

test('bingoState: the middle row needs only four photos', () => {
  const s = bingoState([10, 11, 13, 14]);
  assert.equal(s.lines.length, 1);
  assert.deepEqual(s.lines[0], [10, 11, 12, 13, 14]);
});

test('bingoState: a column and a diagonal at once', () => {
  const s = bingoState(new Set([0, 5, 10, 15, 20, 6, 18, 24]));
  assert.equal(s.lines.length, 2);
});

test('bingoState: a full card', () => {
  const all = [...Array(25).keys()].filter((i) => i !== 12);
  const s = bingoState(all);
  assert.equal(s.full, true);
  assert.equal(s.lines.length, 12);
});

test('bingoFileName names the square and keeps the original extension', () => {
  assert.equal(bingoFileName(promptOf('cake'), 'IMG_1234.jpg'), 'Bingo - Cake slicing - IMG_1234.jpg');
  const long = bingoFileName(promptOf('cake'), 'x'.repeat(200) + '.mov');
  assert.ok(long.length <= 120);
  assert.ok(long.endsWith('.mov'));
  assert.equal(bingoFileName(null, ''), 'Bingo - Square - photo');
  assert.equal(bingoFileName(promptOf('entourage'), 'a.jpg'), 'Bingo - Entourage - a.jpg');
});
