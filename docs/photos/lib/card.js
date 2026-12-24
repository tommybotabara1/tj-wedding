/* Light the Lanterns, the photo card game: the prompts, each guest's own card,
   and which lines are done. Pure, so tests/photos/card.test.mjs can check it
   without a browser. It runs alongside the six-moment photo hunt on /photos/.

   A card is 5 x 5: 24 prompts drawn from PROMPTS plus a free square in the
   middle. The point is photos of Tommy and Jeyan, so every card has the same
   mix (MIX): their program moments, candids of the two of them, guests posing
   with them, and a few of the night's other highlights.

   The draw is seeded by the guest's name, so the same name always gets the
   same card, on any phone or browser (a QR opened in Messenger's in-app
   browser keeps its own storage, apart from Chrome or Safari), and different
   names get different cards. */

export const SIZE = 5;
export const FREE = 'free';
const CENTER = Math.floor((SIZE * SIZE) / 2);

/* id: stable key (stored on the phone; don't rename an id once guests have cards)
   group: which share of the card it belongs to (see MIX)
   label: what fits in a square, short. A word over 8 letters gets a soft
     hyphen (\u00AD): a square on a small phone is only about 48 px across.
   ask: the full prompt, shown when the square is tapped */
export const PROMPTS = [
  /* ---- program: Tommy and Jeyan's big moments, in order ---- */
  { id: 'aisle', group: 'program', label: 'The aisle walk', ask: 'Jeyan walking down the aisle' },
  { id: 'waiting', group: 'program', label: 'Tommy waiting', ask: 'Tommy at the altar, watching Jeyan walk in' },
  { id: 'vows', group: 'program', label: 'The vows', ask: 'Tommy and Jeyan saying their vows' },
  { id: 'rings', group: 'program', label: 'Ring exchange', ask: 'Tommy and Jeyan putting the rings on each other' },
  { id: 'veil', group: 'program', label: 'Veil & cord', ask: 'Tommy and Jeyan under the veil and cord' },
  { id: 'kiss', group: 'program', label: 'The kiss', ask: 'Their first kiss as husband and wife' },
  { id: 'married', group: 'program', label: 'Just married', ask: 'Tommy and Jeyan walking out of the church as husband and wife' },
  { id: 'family', group: 'program', label: 'Family photo', ask: 'Tommy and Jeyan with their families' },
  { id: 'tommyin', group: 'program', label: "Tommy's entrance", ask: 'Tommy making his entrance at the reception' },
  { id: 'reveal', group: 'program', label: "Jeyan's reveal", ask: 'Jeyan appearing at the top of the stairs' },
  { id: 'meeting', group: 'program', label: 'The meeting', ask: 'The moment Tommy and Jeyan meet at the grand entrance' },
  { id: 'firstdance', group: 'program', label: 'First dance', ask: "Tommy and Jeyan's first dance" },
  { id: 'twirl', group: 'program', label: 'Twirl or dip', ask: 'A twirl or a dip during the first dance' },
  { id: 'father', group: 'program', label: 'Father & daughter', ask: 'Jeyan dancing with her dad' },
  { id: 'mother', group: 'program', label: 'Mother & son', ask: 'Tommy dancing with his mom' },
  { id: 'atyourtable', group: 'program', label: 'At your table', ask: 'Tommy and Jeyan stopping by your table' },
  { id: 'cake', group: 'program', label: 'Cake slicing', ask: 'Tommy and Jeyan slicing the cake' },
  { id: 'feeding', group: 'program', label: 'Cake feeding', ask: 'Tommy and Jeyan feeding each other cake' },
  { id: 'cheers', group: 'program', label: "Couple's toast", ask: 'Tommy and Jeyan clinking glasses' },
  { id: 'bouquet', group: 'program', label: 'Bouquet toss', ask: 'Jeyan tossing the bouquet' },
  { id: 'moneytree', group: 'program', label: 'Money tree', ask: 'Tommy and Jeyan at the money tree, during the Dance of Blessings' },
  { id: 'reaction', group: 'program', label: 'Their reaction', ask: 'Tommy and Jeyan reacting to a speech or a message' },
  { id: 'sde', group: 'program', label: 'Same-day edit', ask: 'Tommy and Jeyan watching their same-day edit' },
  { id: 'party', group: 'program', label: 'Party mode', ask: 'Tommy and Jeyan dancing at the after party' },

  /* ---- candid: the two of them, caught in the moment ---- */
  { id: 'bride', group: 'candid', label: 'The bride', ask: 'Jeyan on her own, glowing' },
  { id: 'groom', group: 'candid', label: 'The groom', ask: 'Tommy on his own, looking sharp' },
  { id: 'dress', group: 'candid', label: 'The dress', ask: "Jeyan's dress, head to toe" },
  { id: 'ringshot', group: 'candid', label: 'The rings', ask: 'A close-up of their wedding rings' },
  { id: 'ringcheck', group: 'candid', label: 'Ring check', ask: 'Tommy or Jeyan sneaking a look at their new ring' },
  { id: 'hands', group: 'candid', label: 'Holding hands', ask: 'Tommy and Jeyan holding hands' },
  { id: 'walk', group: 'candid', label: 'Walk together', ask: 'The two of them walking side by side' },
  { id: 'laugh', group: 'candid', label: 'Laughing', ask: 'Tommy and Jeyan laughing together' },
  { id: 'glance', group: 'candid', label: 'Stolen glance', ask: "Tommy and Jeyan looking at each other when they think no one's watching" },
  { id: 'whisper', group: 'candid', label: 'A whisper', ask: 'One of them whispering something to the other' },
  { id: 'forehead', group: 'candid', label: 'Forehead kiss', ask: 'A forehead or cheek kiss' },
  { id: 'handkiss', group: 'candid', label: 'Hand kiss', ask: "Tommy kissing Jeyan's hand" },
  { id: 'hug', group: 'candid', label: 'Big hug', ask: 'Tommy and Jeyan in a big hug' },
  { id: 'backhug', group: 'candid', label: 'Back hug', ask: 'One of them hugging the other from behind' },
  { id: 'fix', group: 'candid', label: 'A little fix', ask: "One of them fixing the other's hair, veil or tie" },
  { id: 'tears', group: 'candid', label: 'Happy tears', ask: 'Tommy or Jeyan wiping away a happy tear' },
  { id: 'surprise', group: 'candid', label: 'Surprise face', ask: 'Tommy or Jeyan looking surprised' },
  { id: 'wink', group: 'candid', label: 'The wink', ask: 'Tommy or Jeyan winking at your camera' },
  { id: 'dinner', group: 'candid', label: 'Dinner date', ask: 'Tommy and Jeyan having their dinner' },
  { id: 'mingling', group: 'candid', label: 'Mingling', ask: 'Tommy or Jeyan chatting with guests' },
  { id: 'littleone', group: 'candid', label: 'Little one', ask: 'Tommy or Jeyan with a little one' },
  { id: 'lola', group: 'candid', label: 'Lolo or Lola', ask: 'Tommy or Jeyan with a lolo or lola' },
  { id: 'moves', group: 'candid', label: 'Silly moves', ask: 'Tommy or Jeyan busting a silly dance move' },
  { id: 'lanterns', group: 'candid', label: 'Under lanterns', ask: 'Tommy and Jeyan under the lanterns' },

  /* ---- with: you (or your table) with the bride and groom, doing something ---- */
  { id: 'selfie', group: 'with', label: 'Your selfie', ask: 'A selfie of you with Tommy, Jeyan, or both' },
  { id: 'groufie', group: 'with', label: 'Groufie', ask: 'A group selfie with Tommy and Jeyan' },
  { id: 'tablephoto', group: 'with', label: 'Table photo', ask: 'Your whole table with Tommy and Jeyan' },
  { id: 'hearts', group: 'with', label: 'Hearts up', ask: 'You and the couple making finger hearts or a big hand heart' },
  { id: 'wings', group: 'with', label: 'Wings out', ask: 'Arms out like airplane wings with Tommy and Jeyan: soaring!' },
  { id: 'sandwich', group: 'with', label: 'Couple sandwich', ask: 'You in the middle, between Tommy and Jeyan' },
  { id: 'jump', group: 'with', label: 'Jump shot', ask: 'Jumping at the same time as Tommy and Jeyan' },
  { id: 'funnyface', group: 'with', label: 'Funny faces', ask: 'Pulling funny faces with the couple' },
  { id: 'highfive', group: 'with', label: 'High five', ask: 'A high five with Tommy or Jeyan' },
  { id: 'cheerswith', group: 'with', label: 'Cheers with them', ask: 'Clinking glasses with Tommy or Jeyan' },
  { id: 'dancewith', group: 'with', label: 'Dance with them', ask: 'Dancing with Tommy or Jeyan' },
  { id: 'hugthem', group: 'with', label: 'Hug the couple', ask: 'A big hug with Tommy and Jeyan' },
  { id: 'copycat', group: 'with', label: 'Copycat', ask: "Your table copying Tommy and Jeyan's pose" },
  { id: 'kisscue', group: 'with', label: 'Kiss on cue', ask: 'Clink your glass with a spoon and catch the kiss that follows' },

  /* ---- event: a few of the night's other highlights ---- */
  { id: 'entourage', group: 'event', label: 'En\u00ADtourage', ask: 'The entourage together, all in one shot' },
  { id: 'sponsors', group: 'event', label: 'Sponsors', ask: 'The principal sponsors together' },
  { id: 'hall', group: 'event', label: 'Lantern hall', ask: 'The lanterns glowing over the hall' },
  { id: 'toast', group: 'event', label: 'Glasses up', ask: 'Guests raising their glasses for the wedding toast' },
  { id: 'airplane', group: 'event', label: 'Paper airplane', ask: 'A paper airplane in flight, or whoever catches one' },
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

/* How many squares of each group a card gets: 7 + 7 + 6 + 4 = 24, so 20 of
   the 24 are Tommy and Jeyan. */
export const MIX = { program: 7, candid: 7, with: 6, event: 4 };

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
export function lineState(filled) {
  const done = new Set(filled);
  done.add(CENTER);
  const lines = LINES.filter((line) => line.every((i) => done.has(i)));
  return { lines, count: done.size, full: done.size === SIZE * SIZE };
}

/* The file name Drive shows, so Tommy and Jeyan can tell which game and
   square a photo was for. The Worker puts the time and the guest's name in front. */
export function cardFileName(prompt, original) {
  const label = prompt ? prompt.label.replace(/\u00AD/g, '') : 'Square';
  // The original name keeps its extension: some phones send no file type and
  // the uploader then goes by it. The Worker cuts names at 120 characters.
  const orig = String(original || 'photo').slice(-60);
  return ('Light the Lanterns - ' + label + ' - ').slice(0, 60) + orig;
}

/* What a phone that has lit a row is told. p: the Worker's answer to /lanterns
   ({open, closed, place, given, other, left}), or null when there is none (no
   signal): then the coordinator goes by the time on this screen. */
export function placeMessage(p, time) {
  if (!p) return { title: 'All lit up!', text: 'You lit a full row at ' + time + '. The first five guests to do it win a prize: show this screen to the coordinator.' };
  if (p.place && p.other) return { title: 'All lit up!', text: 'This phone is already number ' + p.place + ' as ' + p.other + '. It\u2019s one prize per phone, but keep going: we love every photo.' };
  if (p.place && p.given) return { title: 'You\u2019re number ' + p.place + '!', text: 'You lit a full row at ' + time + ', and your prize has been given. Congratulations!' };
  if (p.place) return { title: 'You\u2019re number ' + p.place + '!', text: 'You lit a full row at ' + time + ', one of the first five. Show this screen to the coordinator to claim your prize.' };
  if (!p.open) return { title: 'All lit up!', text: 'You lit a full row. The prizes start on our wedding day, December 27, with photos sent that day.' };
  if (p.closed) return { title: 'All lit up!', text: 'You lit a full row. The game has closed, but we love every photo you send.' };
  if (p.left > 0) return { title: 'All lit up!', text: 'You lit a full row at ' + time + ', but it isn\u2019t on the leaderboard yet. Show this screen to the coordinator.' };
  return { title: 'All lit up!', text: 'You lit a full row. The first five prizes are taken, but one more goes to the most lanterns lit. Keep going!' };
}
