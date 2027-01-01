/* Turns the reception slides and the EL YOU lyrics into docs/keepsake/data.js, for
 * "The Big Screen" and "EL YOU" on the home page:
 *   node tools/build_keepsake.mjs
 * It reads workers/follow/src/slides.json (tools/build_follow_slides.mjs) and docs/show-r8m3/lyrics.js. */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const read = (f) => readFileSync(root + f, 'utf8');

// Left out: things that only made sense in the hall (QR codes, how-tos, the live wall, the party call),
// and the two films the site has no video for.
const SKIP = new Set(['photogame', 'lanternsgame', 'surprise', 'surprise-you', 'sde-title', 'sde', 'guest-film']);
const slides = [];
for (const [id, s] of Object.entries(JSON.parse(read('workers/follow/src/slides.json')))) {
  if (SKIP.has(id) || s.k === 'qr' || s.k === 'wall') continue;
  // Phones got only the logo during the reveal. It's no longer a secret, so the film plays here.
  if (id === 'reveal') { slides.push({ id, k: 'video', t: 'I Do', sub: 'Our civil wedding, December 27, 2024', film: 'civil-wedding' }); continue; }
  if (s.k === 'mono' && id !== 'standby') continue;
  if (s.k === 'video') {
    const film = s.src.replace('.mp4', '');
    if (!existsSync(root + `docs/keepsake/media/${film}.mp4`)) throw new Error('No keepsake copy of ' + film);
    slides.push({ id, k: 'video', t: s.t, film });
  } else slides.push({ id, ...s });
}

const window = {};
new Function('window', read('docs/show-r8m3/lyrics.js'))(window);
const { text, times } = window.TJ_LYRICS['el-you'];
const song = text.replace(/\r/g, '').trim().split(/\n\s*\n/).map((st, i) => {
  const rows = st.split('\n').map((l) => l.trim()).filter(Boolean);
  const h = rows[0].startsWith('#') ? rows.shift().slice(1).replace(/\(\d\)/, '').trim() : '';
  if (rows.length !== times[i].length - 1) throw new Error(`Stanza ${i + 1} (${h}): ${rows.length} lines, ${times[i].length - 1} times`);
  return { h, l: rows.map((r, j) => [r[0], r.slice(2).trim(), times[i][j + 1]]) };
});
song.forEach((s, i) => { if (i && song.slice(0, i).reverse().find((x) => x.h)?.h === s.h) s.h = ''; }); // "Verse 2 (2)" carries on from "Verse 2"

writeFileSync(root + 'docs/keepsake/data.js', '/* Made by tools/build_keepsake.mjs. Change the sources, not this file. */\nwindow.TJ_KEEP = ' + JSON.stringify({ slides, song }) + ';\n');
console.log(slides.length + ' slides, ' + song.length + ' stanzas');
