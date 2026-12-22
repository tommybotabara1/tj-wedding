/* Photo bingo: the prompts, each guest's own card, and which lines are done.
   Pure, so tests/photos/bingo.test.mjs can check it without a browser.

   A card is 5 x 5: 24 prompts drawn from PROMPTS plus a free square in the
   middle. The draw is seeded by the guest's name, so the same name always gets
   the same card, on any phone or browser (a QR opened in Messenger's in-app
   browser keeps its own storage, apart from Chrome or Safari), and different
   names get different cards. */

export const SIZE = 5;
export const FREE = 'free';
const CENTER = Math.floor((SIZE * SIZE) / 2);

/* id: stable key (stored on the phone; don't rename an id once guests have cards)
   label: what fits in a square, short. A word over 8 letters gets a soft
     hyphen (\u00AD): a square on a small phone is only about 48 px across.
   ask: the full prompt, shown when the square is tapped */
export const PROMPTS = [
  // At the church
  { id: 'aisle', label: 'The aisle walk', ask: 'Jeyan walking down the aisle' },
  { id: 'kiss', label: 'The kiss', ask: 'The first kiss as husband and wife' },
  { id: 'rings', label: 'The rings', ask: 'A shot where the wedding rings show' },
  { id: 'veil', label: 'Veil & cord', ask: 'The veil and cord being placed at the church' },
  { id: 'exit', label: 'Church exit', ask: 'The newlyweds walking out of the church' },
  { id: 'entourage', label: 'En\u00ADtourage', ask: 'The entourage together, all in one shot' },
  { id: 'little', label: 'Flower girl', ask: 'The flower girl, the ring bearer or another little one in the entourage' },
  { id: 'sponsors', label: 'Sponsors', ask: 'The principal sponsors together' },
  // At the reception, in program order
  { id: 'lanterns', label: 'Lanterns', ask: 'The lanterns glowing in the hall' },
  { id: 'entrance', label: 'Grand entrance', ask: "Tommy and Jeyan's grand entrance" },
  { id: 'firstdance', label: 'First dance', ask: "The couple's first dance" },
  { id: 'soaring', label: 'Soaring with TJ', ask: 'The "Soaring with TJ" special number' },
  { id: 'father', label: 'Father & daughter', ask: 'The father and daughter dance' },
  { id: 'mother', label: 'Mother & son', ask: 'The mother and son dance' },
  { id: 'plate', label: 'Your plate', ask: 'Your plate, before you dig in' },
  { id: 'groufie', label: 'Groufie', ask: 'A group selfie with Tommy and Jeyan' },
  { id: 'toast', label: 'Glasses up', ask: 'Glasses raised for the wedding toast' },
  { id: 'cake', label: 'Cake slicing', ask: 'Tommy and Jeyan slicing the cake' },
  { id: 'bouquet', label: 'Bouquet toss', ask: 'The bouquet in the air, or whoever catches it' },
  { id: 'airplane', label: 'Paper airplane', ask: 'A paper airplane in flight, or whoever catches one' },
  { id: 'moneytree', label: 'Money tree', ask: 'The Dance of Blessings around the money tree' },
  { id: 'speech', label: 'A speech', ask: 'Someone giving a speech or a message' },
  { id: 'cousins', label: 'Botabara Cousins', ask: 'The Botabara Cousins performing' },
  { id: 'sde', label: 'Same-day edit', ask: 'Guests watching the same-day edit' },
  { id: 'screen', label: 'Big screen', ask: 'Anything on the big screen (a guest photo on the wall counts)' },
  { id: 'dancefloor', label: 'Dance floor', ask: 'A packed dance floor at the after party' },
  { id: 'dj', label: 'The DJ', ask: 'The DJ at work' },
  // Any time
  { id: 'tears', label: 'Happy tears', ask: 'Someone wiping away a happy tear' },
  { id: 'laugh', label: 'Mid-laugh', ask: 'Someone caught mid-laugh' },
  { id: 'candid', label: 'Couple candid', ask: "Tommy and Jeyan when they think no one's looking" },
  { id: 'hands', label: 'Holding hands', ask: 'The newlyweds holding hands' },
  { id: 'dress', label: 'The dress', ask: 'A close-up detail of the wedding dress' },
  { id: 'shoes', label: 'The shoes', ask: "The bride's or the groom's shoes" },
  { id: 'table', label: 'Your table', ask: 'Everyone at your table in one shot' },
  { id: 'flowers', label: 'Table flowers', ask: 'The flowers on your table' },
  { id: 'newfriend', label: 'New friend', ask: 'A selfie with a guest you just met' },
  { id: 'lola', label: 'Lolo or Lola', ask: 'A lolo or lola smiling (or dancing)' },
  { id: 'kid', label: 'Little guest', ask: 'The youngest guest you can find, having fun' },
  { id: 'bestdressed', label: 'Best dressed', ask: 'The best-dressed guest you see (ask them first)' },
  { id: 'move', label: 'Dance move', ask: 'Someone showing off their best dance move' },
  { id: 'hug', label: 'Big hug', ask: 'A big hug between two guests' },
  { id: 'sparkle', label: 'Sparkle', ask: 'Something that sparkles' },
  { id: 'blue', label: 'Some\u00ADthing blue', ask: 'Something blue' },
  { id: 'phones', label: 'Phones up', ask: 'A crowd of phones up, filming the couple' },
  { id: 'jump', label: 'Jump shot', ask: 'Your table jumping at the same time' },
];

const BY_ID = new Map(PROMPTS.map((p) => [p.id, p]));
export const promptOf = (id) => BY_ID.get(id) || null;

/* Forgiving about capitals, accents' spelling and spacing, so "Maria  santos"
   and "maria santos" get the same card. */
export function nameKey(name) {
  const t = String(name == null ? '' : name);
  return (t.normalize ? t.normalize('NFKC') : t).toLowerCase().replace(/\s+/g, ' ').trim();
}

/* FNV-1a, 32 bits: a small, stable hash of the name. */
export function seedOf(name) {
  const s = nameKey(name);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/* mulberry32: a tiny seeded random, the same on every browser. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* The four-digit number printed on the card, for fun and for telling cards apart. */
export const cardNo = (seed) => 1000 + (seed % 9000);

/* → array of 25 ids, row by row, with FREE in the middle. */
export function cardFor(name, pool = PROMPTS) {
  const rand = rng(seedOf(name));
  const ids = pool.map((p) => p.id);
  for (let i = ids.length - 1; i > 0; i--) { // Fisher-Yates
    const j = Math.floor(rand() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const pick = ids.slice(0, SIZE * SIZE - 1);
  pick.splice(CENTER, 0, FREE);
  return pick;
}

/* Every row, column and both diagonals, as lists of square indexes. */
export const LINES = (() => {
  const out = [];
  const r = [...Array(SIZE).keys()];
  r.forEach((i) => out.push(r.map((j) => i * SIZE + j)));     // rows
  r.forEach((j) => out.push(r.map((i) => i * SIZE + j)));     // columns
  out.push(r.map((i) => i * SIZE + i));                       // ↘
  out.push(r.map((i) => i * SIZE + (SIZE - 1 - i)));          // ↙
  return out;
})();

/* filled: a Set (or array) of the square indexes that count as done; the free
   square always counts. → {lines: [[...indexes], ...], count, full} */
export function bingoState(filled) {
  const done = new Set(filled);
  done.add(CENTER);
  const lines = LINES.filter((line) => line.every((i) => done.has(i)));
  return { lines, count: done.size, full: done.size === SIZE * SIZE };
}

/* The file name Drive shows, so Tommy and Jeyan can tell which square a photo
   was for. The Worker puts the time and the guest's name in front. */
export function bingoFileName(prompt, original) {
  const label = prompt ? prompt.label.replace(/\u00AD/g, '') : 'Square';
  // The original name keeps its extension: some phones send no file type and
  // the uploader then goes by it. The Worker cuts names at 120 characters.
  const orig = String(original || 'photo').slice(-60);
  return ('Bingo - ' + label + ' - ').slice(0, 60) + orig;
}
