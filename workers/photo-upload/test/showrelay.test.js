import { describe, it, expect } from 'vitest';
import { env } from 'cloudflare:workers';
import { createExecutionContext } from 'cloudflare:test';
import { handle } from '../src/index.js';
import { svcFor, fakeGoogle } from './helpers.js';

const ADMIN = 'test admin';
let names = 0;

// Opens a socket on /show/ws. Each test uses its own relay (?relay=) so state can't leak between tests.
async function open(relay, { role = 'remote', password = ADMIN, name = 'P' + (++names), auth = true } = {}) {
  const res = await handle(new Request('https://upload.test/show/ws?relay=' + relay, { headers: { Upgrade: 'websocket' } }), env, createExecutionContext(), svcFor({ google: fakeGoogle() }));
  expect(res.status).toBe(101);
  const ws = res.webSocket;
  ws.accept();
  const msgs = [];
  const waiters = [];
  let closed = null;
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    msgs.push(m);
    for (const w of [...waiters]) if (w.test(m)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(m); }
  });
  ws.addEventListener('close', (e) => { closed = e.code; for (const w of waiters.splice(0)) w.resolve({ closed: e.code }); });
  const c = {
    ws, msgs,
    get closed() { return closed; },
    send: (m) => ws.send(typeof m === 'string' ? m : JSON.stringify(m)),
    // The next message of a type (or one already received since `from`), or {closed} if the socket closes.
    next(type, test = () => true, from = 0) {
      const have = msgs.slice(from).find((m) => m.type === type && test(m));
      if (have) return Promise.resolve(have);
      if (closed !== null) return Promise.resolve({ closed });
      return new Promise((resolve, reject) => {
        waiters.push({ test: (m) => m.type === type && test(m), resolve });
        setTimeout(() => reject(new Error('no ' + type + ' message')), 2000);
      });
    },
    // Resolves true if no message of `type` arrives within ms.
    async none(type, ms = 150) {
      const n = msgs.filter((m) => m.type === type).length;
      await new Promise((r) => setTimeout(r, ms));
      return msgs.filter((m) => m.type === type).length === n;
    },
    waitClose() {
      if (closed !== null) return Promise.resolve(closed);
      return new Promise((resolve) => ws.addEventListener('close', (e) => resolve(e.code)));
    },
  };
  if (auth) {
    c.send({ type: 'auth', password, role, name });
    if (password === ADMIN) await c.next('presence');
  }
  return c;
}

const STATE = { levels: { music: 0.8, video: 1, musicMuted: true, videoMuted: false }, state: { i: 14, step: 0, black: false, mono: false }, at: 1000, video: null, music: { title: 'Palagi', paused: false, t: 12, d: 200, err: false, vol: 0.8 } };

describe('show relay', () => {
  it('a wrong password closes the socket with 4003', async () => {
    const c = await open('r1', { password: 'nope' });
    expect(await c.waitClose()).toBe(4003);
  });

  it('a message before auth closes the socket', async () => {
    const c = await open('r2', { auth: false });
    c.send({ type: 'cmd', cmd: 'next' });
    expect(await c.waitClose()).toBe(4003);
  });

  it('an unknown role is refused', async () => {
    const c = await open('r2b', { auth: false });
    c.send({ type: 'auth', password: ADMIN, role: 'screen', name: 'x' });
    expect(await c.waitClose()).toBe(4003);
  });

  it('the laptop state reaches phones, and a phone that joins later gets the latest', async () => {
    const lap = await open('r3', { role: 'laptop' });
    const p1 = await open('r3');
    lap.send({ type: 'state', ...STATE });
    const got = await p1.next('state', (m) => m.state);
    expect(got).toMatchObject(STATE);
    expect(typeof got.seenAt).toBe('number');
    const p2 = await open('r3');
    expect(await p2.next('state', (m) => m.state)).toMatchObject(STATE);
  });

  it('relays explicit mute states for music and video only', async () => {
    const lap = await open('mute', { role: 'laptop' });
    const phone = await open('mute', { name: 'Test' });
    phone.send({ type:'cmd', cmd:'mute', media:'other', muted:true });
    phone.send({ type:'cmd', cmd:'mute', media:'music', muted:'false' });
    for (const media of ['music','video']) for (const muted of [true,false]) {
      const start = lap.msgs.length;
      const message = { type:'cmd', cmd:'mute', media, muted };
      phone.send({ ...message, extra:true });
      expect(await lap.next('cmd', () => true, start)).toEqual({ ...message, by:'Test' });
    }
  });

  it('relays only bounded numeric volume commands for music and video', async () => {
    const lap = await open('levels', { role: 'laptop' });
    const phone = await open('levels', { name: 'Test' });
    for (const level of [-1, 1.1, '0.2', null]) phone.send({ type:'cmd', cmd:'volume', media:'video', level });
    phone.send({ type:'cmd', cmd:'volume', media:'other', level:0.5 });
    for (const [media, level] of [['video',0], ['music',1], ['music',0.35]]) {
      const start = lap.msgs.length;
      phone.send({ type:'cmd', cmd:'volume', media, level, extra:true });
      expect(await lap.next('cmd', () => true, start)).toEqual({ type:'cmd', cmd:'volume', media, level, by:'Test' });
    }
  });

  it('a phone command reaches the laptop with only the allowed fields', async () => {
    const lap = await open('r4', { role: 'laptop' });
    const p = await open('r4', { name: 'Tommy' });
    p.send({ type: 'cmd', cmd: 'go', i: 20, step: 0, extra: 'x' });
    expect(await lap.next('cmd')).toEqual({ type: 'cmd', cmd: 'go', i: 20, step: 0, by: 'Tommy' });
    p.send({ type: 'cmd', cmd: 'go', i: 21, step: 0, id: 'journey-avp' });
    expect(await lap.next('cmd', (m) => m.id === 'journey-avp')).toEqual({ type: 'cmd', cmd: 'go', i: 21, step: 0, id: 'journey-avp', by: 'Tommy' });
    p.send({ type: 'cmd', cmd: 'view', v: 'reset' });
    p.send({ type: 'cmd', cmd: 'view', v: 'lanterns', extra: true });
    expect(await lap.next('cmd', (m) => m.cmd === 'view')).toEqual({ type: 'cmd', cmd: 'view', v: 'lanterns', by: 'Tommy' });
    p.send({ type: 'cmd', cmd: 'song', index: 1 });
    p.send({ type: 'cmd', cmd: 'song', index: 1, id: 'lyrics-elyou', extra: true });
    expect(await lap.next('cmd', (m) => m.cmd === 'song')).toEqual({ type: 'cmd', cmd: 'song', index: 1, id: 'lyrics-elyou', by: 'Tommy' });
    p.send({ type: 'cmd', cmd: 'quick', index: 5 });
    p.send({ type: 'cmd', cmd: 'seek', media: 'music', track: 'X', t: -1 });
    p.send({ type: 'cmd', cmd: 'quick', index: 4, extra: true });
    expect(await lap.next('cmd', m => m.cmd === 'quick')).toEqual({ type: 'cmd', cmd: 'quick', index: 4, by: 'Tommy' });
    for (const media of ['music','video']) {
      const seek = { type: 'cmd', cmd: 'seek', media, t: 14.2, track: 'X' };
      p.send({ ...seek, extra: true });
      expect(await lap.next('cmd', m => m.cmd === 'seek' && m.media === media)).toEqual({ ...seek, by: 'Tommy' });
    }
    p.send({ type: 'cmd', cmd: 'video', v: 'pause' });
    expect(await lap.next('cmd', (m) => m.cmd === 'video')).toEqual({ type: 'cmd', cmd: 'video', v: 'pause', by: 'Tommy' });
    p.send({ type: 'cmd', cmd: 'music', m: 'fade' });
    expect(await lap.next('cmd', (m) => m.cmd === 'music')).toEqual({ type: 'cmd', cmd: 'music', m: 'fade', by: 'Tommy' });
    p.send({ type: 'cmd', cmd: 'next' });
    expect(await lap.next('cmd', (m) => m.cmd === 'next')).toEqual({ type: 'cmd', cmd: 'next', by: 'Tommy' });
  });

  it('unknown or malformed commands are dropped', async () => {
    const lap = await open('r5', { role: 'laptop' });
    const p = await open('r5');
    p.send({ type: 'cmd', cmd: 'eval' });
    p.send({ type: 'cmd', cmd: 'go', i: 'x' });
    p.send({ type: 'cmd', cmd: 'go', i: 3, step: 0, id: '<script>' });
    p.send({ type: 'cmd', cmd: 'video', v: 'explode' });
    p.send({ type: 'cmd', cmd: 'music', m: 'louder' });
    p.send('not json');
    expect(await lap.none('cmd')).toBe(true);
  });

  it('a command with no laptop connected answers nolaptop', async () => {
    const p = await open('r6');
    p.send({ type: 'cmd', cmd: 'next' });
    expect(await p.next('nolaptop')).toEqual({ type: 'nolaptop' });
  });

  it('presence counts laptops and phones as they join and leave', async () => {
    const p = await open('r7');
    expect(p.msgs.at(-1)).toEqual({ type: 'presence', laptops: 0, phones: 1 });
    const from = p.msgs.length;
    const lap = await open('r7', { role: 'laptop' });
    expect(await p.next('presence', (m) => m.laptops === 1, from)).toEqual({ type: 'presence', laptops: 1, phones: 1 });
    lap.ws.close(1000, 'bye');
    expect(await p.next('presence', (m) => m.laptops === 0, from + 1)).toEqual({ type: 'presence', laptops: 0, phones: 1 });
  });

  it('oversize messages are ignored', async () => {
    const lap = await open('r8', { role: 'laptop' });
    const p = await open('r8');
    p.send({ type: 'cmd', cmd: 'next', pad: 'x'.repeat(5000) });
    expect(await lap.none('cmd')).toBe(true);
  });

  it('a laptop cannot send commands and a phone cannot send state', async () => {
    const lap = await open('r9', { role: 'laptop' });
    const p = await open('r9');
    lap.send({ type: 'cmd', cmd: 'next' });
    p.send({ type: 'state', ...STATE });
    expect(await lap.none('cmd')).toBe(true);
    expect(await p.none('state')).toBe(true);
  });

  it('answers ping with pong', async () => {
    const p = await open('r10');
    p.send({ type: 'ping' });
    expect(await p.next('pong')).toEqual({ type: 'pong' });
  });

  it('a plain GET without the upgrade is 426', async () => {
    const res = await handle(new Request('https://upload.test/show/ws'), env, createExecutionContext(), svcFor({ google: fakeGoogle() }));
    expect(res.status).toBe(426);
  });
});
