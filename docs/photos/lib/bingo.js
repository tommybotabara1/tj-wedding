/* Photo bingo: the prompts, each guest's own card, and which lines are done.
   Pure, so tests/photos/bingo.test.mjs can check it without a browser.

   A card is 5 x 5: 24 prompts drawn from PROMPTS plus a free square in the
   middle. The point is photos of Tommy and Jeyan, so every card has the same
   mix (MIX): 18 of them, and 6 of the night's other highlights.

   The draw is seeded by the guest's name, so the same name always gets the
   same card, on any phone or browser (a QR opened in Messenger's in-app
   browser keeps its own storage, apart from Chrome or Safari), and different
   names get different cards. */

export const SIZE = 5;
export const FREE = 'free';
const CENTER = Math.floor((SIZE * SIZE) / 2);

/* id: stable key (stored on the phone; don't rename an id once guests have cards)
   group: 'tj' for Tommy and Jeyan, 'event' for the other highlights (see MIX)
   label: what fits in a square, short. A word over 8 letters gets a soft
     hyphen (\u00AD): a square on a small phone is only about 48 px across.
   ask: the full prompt, shown when the square is tapped */
export const PROMPTS = [
  /* ---- Tommy and Jeyan: most of every card ---- */
  // At the church
  { id: 'aisle', group: 'tj', label: 'The aisle walk', ask: 'Jeyan walking down the aisle' },
  { id: 'waiting', group: 'tj', label: 'Tommy waiting', ask: 'Tommy at the altar, watching Jeyan walk in' },
  { id: 'vows', group: 'tj', label: 'The vows', ask: 'Tommy and Jeyan saying their vows' },
  { id: 'rings', group: 'tj', label: 'Ring exchange', ask: 'Tommy and Jeyan putting the rings on each other' },
  { id: 'veil', group: 'tj', label: 'Veil & cord', ask: 'Tommy and Jeyan under the veil and cord' },
  { id: 'kiss', group: 'tj', label: 'The kiss', ask: 'Their first kiss as husband and wife' },
  { id: 'married', group: 'tj', label: 'Just married', ask: 'Tommy and Jeyan walking out of the church as husband and wife' },
  { id: 'family', group: 'tj', label: 'Family photo', ask: 'Tommy and Jeyan with their families' },
  // At the reception, in program order
  { id: 'tommyin', group: 'tj', label: "Tommy's entrance", ask: 'Tommy making his entrance at the reception' },
  { id: 'reveal', group: 'tj', label: "Jeyan's reveal", ask: 'Jeyan appearing at the top of the stairs' },
  { id: 'meeting', group: 'tj', label: 'The meeting', ask: 'The moment Tommy and Jeyan meet at the grand entrance' },
  { id: 'firstdance', group: 'tj', label: 'First dance', ask: "Tommy and Jeyan's first dance" },
  { id: 'twirl', group: 'tj', label: 'Twirl or dip', ask: 'A twirl or a dip during the first dance' },
  { id: 'father', group: 'tj', label: 'Father & daughter', ask: 'Jeyan dancing with her dad' },
  { id: 'mother', group: 'tj', label: 'Mother & son', ask: 'Tommy dancing with his mom' },
  { id: 'atyourtable', group: 'tj', label: 'At your table', ask: 'Tommy and Jeyan stopping by your table' },
  { id: 'cake', group: 'tj', label: 'Cake slicing', ask: 'Tommy and Jeyan slicing the cake' },
  { id: 'cheers', group: 'tj', label: "Couple's toast", ask: 'Tommy and Jeyan clinking glasses' },
  { id: 'bouquet', group: 'tj', label: 'Bouquet toss', ask: 'Jeyan tossing the bouquet' },
  { id: 'moneytree', group: 'tj', label: 'Money tree', ask: 'Tommy and Jeyan at the money tree, during the Dance of Blessings' },
  { id: 'reaction', group: 'tj', label: 'Their reaction', ask: 'Tommy and Jeyan reacting to a speech or a message' },
  { id: 'sde', group: 'tj', label: 'Same-day edit', ask: 'Tommy and Jeyan watching their same-day edit' },
  { id: 'party', group: 'tj', label: 'Party mode', ask: 'Tommy and Jeyan dancing at the after party' },
  // Any time
  { id: 'bride', group: 'tj', label: 'The bride', ask: 'Jeyan on her own, glowing' },
  { id: 'groom', group: 'tj', label: 'The groom', ask: 'Tommy on his own, looking sharp' },
  { id: 'dress', group: 'tj', label: 'The dress', ask: "Jeyan's dress, head to toe" },
  { id: 'ringshot', group: 'tj', label: 'The rings', ask: 'A close-up of their wedding rings' },
  { id: 'hands', group: 'tj', label: 'Holding hands', ask: 'Tommy and Jeyan holding hands' },
  { id: 'laugh', group: 'tj', label: 'Laughing', ask: 'Tommy and Jeyan laughing together' },
  { id: 'glance', group: 'tj', label: 'Stolen glance', ask: "Tommy and Jeyan looking at each other when they think no one's watching" },
  { id: 'whisper', group: 'tj', label: 'A whisper', ask: 'One of them whispering something to the other' },
  { id: 'forehead', group: 'tj', label: 'Forehead kiss', ask: 'A forehead or cheek kiss' },
  { id: 'hug', group: 'tj', label: 'Big hug', ask: 'Tommy and Jeyan in a big hug' },
  { id: 'tears', group: 'tj', label: 'Happy tears', ask: 'Tommy or Jeyan wiping away a happy tear' },
  { id: 'lanterns', group: 'tj', label: 'Under lanterns', ask: 'Tommy and Jeyan under the lanterns' },
  { id: 'selfie', group: 'tj', label: 'Your selfie', ask: 'A selfie of you with Tommy, Jeyan, or both' },
  { id: 'groufie', group: 'tj', label: 'Groufie', ask: 'A group selfie with Tommy and Jeyan' },

  /* ---- Event highlights: a few on every card ---- */
  { id: 'entourage', group: 'event', label: 'En\u00ADtourage', ask: 'The entourage together, all in one shot' },
  { id: 'sponsors', group: 'event', label: 'Sponsors', ask: 'The principal sponsors together' },
  { id: 'hall', group: 'event', label: 'Lantern hall', ask: 'The lanterns glowing over the hall' },
  { id: 'soaring', group: 'event', label: 'Soaring with TJ', ask: 'The "Soaring with TJ" special number' },
  { id: 'flute', group: 'event', label: 'Flute serenade', ask: 'The flute serenade during dinner' },
  { id: 'gravity', group: 'event', label: 'Defying Gravity', ask: 'The "Defying Gravity" special number' },
  { id: 'toast', group: 'event', label: 'Glasses up', ask: 'Guests raising their glasses for the wedding toast' },
  { id: 'airplane', group: 'event', label: 'Paper airplane', ask: 'A paper airplane in flight, or whoever catches one' },
  { id: 'cousins', group: 'event', label: 'Botabara Cousins', ask: 'The Botabara Cousins performing' },
  { id: 'speech', group: 'event', label: 'A speech', ask: 'Someone giving a speech or a message for the couple' },
  { id: 'screen', group: 'event', label: 'Big screen', ask: 'Tommy and Jeyan up on the big screen' },
  { id: 'dancefloor', group: 'event', label: 'Dance floor', ask: 'A packed dance floor at the after party' },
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

/* How many squares of each group a card gets: 18 + 6 = 24. */
export const MIX = { tj: 18, event: 6 };

/* → array of 25 ids, row by row, with FREE in the middle. */
export function cardFor(name, pool = PROMPTS, mix = MIX) {
  const rand = rng(seedOf(name));
  const shuffle = (ids) => { // Fisher-Yates
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    return ids;
  };
  let pick = [];
  Object.keys(mix).forEach((g) => {
    pick = pick.concat(shuffle(pool.filter((p) => p.group === g).map((p) => p.id)).slice(0, mix[g]));
  });
  pick = shuffle(pick).slice(0, SIZE * SIZE - 1);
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
