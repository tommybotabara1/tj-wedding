/* Turns the LED show's cue list into the slides guests see on tomyjeyan.com/live/.
 * Run after any change to docs/show-r8m3/cues.js or lyrics.js, then deploy workers/follow:
 *   node tools/build_follow_slides.mjs
 * The slides live inside the Worker, which sends one at a time, so nobody can read ahead. */
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const window = {};
for (const f of ['cues.js', 'lyrics.js']) new Function('window', readFileSync(root + 'docs/show-r8m3/' + f, 'utf8'))(window);

const MONO = { k: 'mono' };
const WALL = { k: 'wall' };
// Videos with a small silent copy in docs/live/media. Any other video shows its title only.
const clip = (src) => {
  const name = (src || '').split('/').pop().split('?')[0];
  const f = root + 'docs/live/media/' + name;
  return existsSync(f) ? { src: name, mb: Math.max(1, Math.round(statSync(f).size / 1e6)) } : {};
};
const stanzas = (key) => window.TJ_LYRICS[key].text.replace(/\r/g, '').split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean)
  .map((s) => s.split('\n').filter((l) => !l.startsWith('#')).map((l) => l.replace(/^[JTB]:\s*/, '').trim()).filter(Boolean));

function slide(c) {
  switch (c.kind) {
    case 'title': return { k: 'title', t: c.title, ...(c.kicker && { kick: c.kicker }), ...(c.sub && { sub: c.sub }), ...(c.credit && { credit: c.credit }) };
    case 'names': return { k: 'names', t: c.title, kick: 'Wedding Entourage',
      names: c.names.map((n, i) => c.roles ? { a: n[0], role: n[1] } : { a: n[0], ...(n[1] && { b: n[1] }), ...(c.captions && { cap: c.captions[i] }) }) };
    case 'lyrics': return { k: 'lyrics', t: window.TJ_LYRICS[c.lyrics].title, sub: c.by, st: stanzas(c.lyrics) };
    case 'video': return { k: 'video', t: c.title, ...clip(c.src) };
    case 'qr': return { k: 'qr', t: c.title, list: c.steps || c.moments, ordered: !!c.steps };
    case 'photowall': return WALL;
    default: return MONO; // standby, party, and the reveal: a surprise, so phones get the logo and nothing else
  }
}
const out = {};
for (const c of window.TJ_CUES) out[c.id] = slide(c);
const text = JSON.stringify(out, null, 1);
if (/civil|2024/i.test(text)) throw new Error('The civil wedding surprise is in the guest slides');
writeFileSync(root + 'workers/follow/src/slides.json', text + '\n');
console.log(Object.keys(out).length + ' slides');
