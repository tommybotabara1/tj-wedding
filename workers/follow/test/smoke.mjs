/* The whole path with a pretend booth and many pretend phones. Put ADMIN_PASSWORD=x in .dev.vars
 * (gitignored) here and in ../photo-upload, plus RELAY_URL=http://127.0.0.1:8796/show/ws here, then with photo-upload's wrangler:
 *   in ../photo-upload: wrangler dev --port 8796     then here: wrangler dev --port 8795
 *   node test/smoke.mjs [phones] */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const N = +process.argv[2] || 200;
const RELAY = process.env.RELAY || 'ws://127.0.0.1:8796/show/ws', LIVE = process.env.LIVE || 'ws://127.0.0.1:8795/ws';
const window = {};
new Function('window', readFileSync(new URL('../../../docs/show-r8m3/cues.js', import.meta.url), 'utf8'))(window);
const at = (id) => window.TJ_CUES.findIndex((c) => c.id === id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(f, what, ms = 20000) { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('timed out: ' + what); await wait(20); } return Date.now() - t; }

function booth() {
  const ws = new WebSocket(RELAY); let cmds = 0;
  ws.onopen = () => ws.send(JSON.stringify({ type: 'auth', password: 'x', role: 'laptop', name: 'booth' }));
  ws.onmessage = (e) => { if (JSON.parse(e.data).type === 'cmd') cmds++; };
  return { ws, cmds: () => cmds, state: (id, more = {}, video = null) => ws.send(JSON.stringify({ type: 'state', at: Date.now(), video, state: { i: at(id), step: 0, black: false, mono: false, view: '', ...more } })) };
}
let b = booth();
await until(() => b.ws.readyState === 1, 'booth');
await wait(300); b.state('welcome');
const phones = Array.from({ length: N }, () => {
  const p = { n: 0, m: null };
  p.ws = new WebSocket(LIVE, { headers: { Origin: 'https://tomyjeyan.com' } });
  p.ws.onmessage = (e) => { if (e.data === 'pong') { p.pong = true; return; } p.n++; p.m = JSON.parse(e.data); };
  return p;
});
const all = (f) => phones.every((p) => p.m && f(p.m));
console.log(N + ' phones joined and showing the slide:', await until(() => all((m) => m.on && m.slide.t === 'Tommy & Jeyan'), 'join'), 'ms');
for (const id of ['ent-sponsors', 'toast', 'elyou', 'photohunt']) { b.state(id); const t = window.TJ_CUES[at(id)].title; console.log('  ' + t + ':', await until(() => all((m) => m.slide.t === t), id), 'ms'); }
b.state('lyrics-elyou', { step: 6 }); await until(() => all((m) => m.slide.k === 'lyrics'), 'lyrics');
b.state('entrance'); await until(() => all((m) => m.slide.k === 'mono'), 'entrance');
let n = phones[0].n;
b.state('reveal', {}, { id: 'reveal', t: 1, d: 29, paused: false }); await wait(800);
assert.equal(phones[0].n, n, 'the reveal sent something'); console.log('reveal: phones got nothing');
b.state('lovestory', {}, { id: 'lovestory', t: 0, d: 180, paused: false }); await until(() => all((m) => m.video && !m.video.paused), 'video');
n = phones[0].n;
for (let t = 1; t <= 3; t++) { await wait(1000); b.state('lovestory', {}, { id: 'lovestory', t, d: 180, paused: false }); }
await wait(300); assert.equal(phones[0].n, n, 'progress ticks reached phones');
b.state('lovestory', {}, { id: 'lovestory', t: 90, d: 180, paused: false }); await until(() => all((m) => m.video.t >= 90), 'jump');
b.state('lovestory', {}, { id: 'lovestory', t: 91, d: 180, paused: true }); await until(() => all((m) => m.video.paused), 'pause');
console.log('video: play, jump and pause reach every phone; progress ticks do not');
phones[0].ws.send(JSON.stringify({ type: 'cmd', cmd: 'next' })); phones[1].ws.send('ping'); await until(() => phones[1].pong, 'pong');
b.ws.close(); await until(() => all((m) => !m.on), 'booth gone'); console.log('booth offline: phones told');
b = booth(); await until(() => b.ws.readyState === 1, 'booth 2'); await wait(200); b.state('toast');
await until(() => all((m) => m.on && /Toast/.test(m.slide.t)), 'booth back'); console.log('booth back: phones follow again');
assert.equal(b.cmds(), 0, 'a guest reached the booth');
const bad = new WebSocket(LIVE, { headers: { Origin: 'https://evil.example' } }); let refused = false; bad.onerror = () => { refused = true; }; await until(() => refused, 'other sites refused');
phones.forEach((p) => p.ws.close()); b.ws.close(); console.log('ALL OK'); await wait(300); process.exit(0);
