/* The LED show's phone remote (GET /show/ws): one Durable Object holding
 * WebSockets from the booth laptop's control page ("laptop") and phones
 * ("remote"). The laptop stays the brain: it sends its show state, the relay
 * keeps the latest copy and passes it to every phone; phones send commands,
 * which go to the laptop(s) only. Uses the hibernation API, so an idle
 * evening of open sockets costs next to nothing.
 *
 * Wire protocol (JSON text frames, at most MAX characters):
 *   any  -> {type:'auth', password, role:'laptop'|'remote', name}   first message; else close 4003
 *   any  -> {type:'ping'}                                            <- {type:'pong'}
 *   laptop -> {type:'state', state, at, video, music}                -> phones: same + seenAt
 *   remote -> {type:'cmd', cmd, ...}                                 -> laptops: whitelisted fields + by
 *   relay  -> {type:'presence', laptops, phones} on every join/leave; {type:'nolaptop'} for a cmd nobody can run
 */
import { DurableObject } from 'cloudflare:workers';
import { secretMatches } from './http.js';

const MAX = 4096;
const MAX_SOCKETS = 40;
const ROLES = ['laptop', 'remote'];
const VIDEO = ['play', 'pause', 'restart', 'back', 'fwd', 'voldown', 'volup'];
const MUSIC = ['play', 'pause', 'next', 'fade', 'voldown', 'volup'];
const int = (n) => Number.isInteger(n) && n >= 0 && n < 1000;

// Only these commands, with only these fields, ever reach the laptop.
function command(msg) {
  switch (msg.cmd) {
    case 'next': case 'prev': case 'black': case 'mono': return { cmd: msg.cmd };
    // The cue id travels too: the laptop finds the cue by id, so a phone with an older or newer cue list still lands on the right slide.
    case 'go': return int(msg.i) && int(msg.step) && (msg.id === undefined || (typeof msg.id === 'string' && /^[a-z0-9-]{1,40}$/.test(msg.id))) ? { cmd: 'go', i: msg.i, step: msg.step, ...(msg.id ? { id: msg.id } : {}) } : null;
    // Photo wall or leaderboard over the current cue; one of the current cue's own songs.
    case 'view': return ['wall', 'lanterns'].includes(msg.v) ? { cmd: 'view', v: msg.v } : null;
    case 'song': return int(msg.index) && typeof msg.id === 'string' && /^[a-z0-9-]{1,40}$/.test(msg.id) ? { cmd: 'song', index: msg.index, id: msg.id } : null;
    case 'quick':
      return int(msg.index) && msg.index < 5 ? { cmd: 'quick', index: msg.index } : null;
    case 'mute':
      if (!['music','video'].includes(msg.media) || typeof msg.muted !== 'boolean') return null;
      return { cmd: 'mute', media: msg.media, muted: msg.muted };
    case 'volume':
      if (!['music','video'].includes(msg.media) || !Number.isFinite(msg.level) || msg.level < 0 || msg.level > 1) return null;
      return { cmd: 'volume', media: msg.media, level: Math.round(msg.level * 20) / 20 };
    case 'seek':
      if (!['video','music'].includes(msg.media) || !Number.isFinite(msg.t) || msg.t < 0 ||
          typeof msg.track !== 'string' || !msg.track || msg.track.length > 256) return null;
      return { cmd: 'seek', media: msg.media, t: msg.t, track: msg.track };
    case 'video': return VIDEO.includes(msg.v) ? { cmd: 'video', v: msg.v } : null;
    case 'music': return MUSIC.includes(msg.m) ? { cmd: 'music', m: msg.m } : null;
    default: return null;
  }
}

const send = (ws, m) => { try { ws.send(JSON.stringify(m)); } catch (e) { /* closing */ } };
const roleOf = (ws) => (ws.deserializeAttachment() || {}).role || null;

export class ShowRelay extends DurableObject {
  async fetch(request) {
    if ((request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') return new Response('expected websocket', { status: 426 });
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return new Response('too many', { status: 429 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ role: null });
    return new Response(null, { status: 101, webSocket: client });
  }

  sockets(role, except) {
    return this.ctx.getWebSockets().filter((ws) => ws !== except && roleOf(ws) === role);
  }

  presence(except) {
    const m = { type: 'presence', laptops: this.sockets('laptop', except).length, phones: this.sockets('remote', except).length };
    for (const ws of this.ctx.getWebSockets()) if (ws !== except && roleOf(ws)) send(ws, m);
  }

  async webSocketMessage(ws, data) {
    if (typeof data !== 'string' || data.length > MAX) return;
    let msg;
    try { msg = JSON.parse(data); } catch (e) { return; }
    if (!msg || typeof msg !== 'object') return;
    const me = ws.deserializeAttachment() || {};

    if (!me.role) {
      const ok = msg.type === 'auth' && ROLES.includes(msg.role) && (await secretMatches(String(msg.password || ''), this.env.ADMIN_PASSWORD));
      if (!ok) { try { ws.close(4003, 'auth'); } catch (e) { /* gone */ } return; }
      ws.serializeAttachment({ role: msg.role, name: String(msg.name || '').trim().slice(0, 30) || 'someone' });
      this.presence();
      if (msg.role === 'remote') {
        const snap = await this.ctx.storage.get('snap');
        if (snap) send(ws, { type: 'state', ...snap });
      }
      return;
    }

    if (msg.type === 'ping') { send(ws, { type: 'pong' }); return; }

    if (me.role === 'laptop' && msg.type === 'state' && msg.state && typeof msg.state === 'object') {
      const snap = { state: msg.state, at: Number(msg.at) || 0, video: msg.video || null, music: msg.music || null, levels: msg.levels || null, seenAt: Date.now() };
      await this.ctx.storage.put('snap', snap);
      for (const p of this.sockets('remote')) send(p, { type: 'state', ...snap });
      return;
    }

    if (me.role === 'remote' && msg.type === 'cmd') {
      const c = command(msg);
      if (!c) return;
      const laptops = this.sockets('laptop');
      if (!laptops.length) { send(ws, { type: 'nolaptop' }); return; }
      for (const l of laptops) send(l, { type: 'cmd', ...c, by: me.name });
    }
  }

  async webSocketClose(ws, code) {
    try { ws.close(code === 1005 ? 1000 : code, 'bye'); } catch (e) { /* already closed */ }
    this.presence(ws);
  }

  async webSocketError(ws) {
    this.presence(ws);
  }
}
