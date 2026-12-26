/* live.tomyjeyan.com: the server behind tomyjeyan.com/live/.
 *
 * One Durable Object listens to the LED show's relay (a WebSocket, as one more
 * "remote") and passes the current slide to guests' phones. Guests can only
 * listen: whatever a phone sends is ignored. The booth laptop, the show's relay
 * and the photo wall don't know guests exist.
 *
 *   GET /ws  -> {on, idle, slide, video:{t,paused}|null} on joining and on each change
 *   phone -> "ping" <- "pong", answered without waking the object
 */
import { DurableObject } from 'cloudflare:workers';
import { slideFor, videoFor, videoTime, videoMoved } from './view.js';

const MAX_GUESTS = 600;
const CHECK_MS = 10000;
const CONNECT_MS = 8000;
const QUIET_MS = 25000;           // no word from the relay for this long: the line is dead
const IDLE_MS = 15 * 60 * 1000;   // the booth has been away this long: the show isn't running
const ORIGIN = /^(https:\/\/(www\.)?tomyjeyan\.com|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/ws') return new Response('Not found', { status: 404 });
    if ((request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') return new Response('expected websocket', { status: 426 });
    if (!ORIGIN.test(request.headers.get('Origin') || '')) return new Response('forbidden', { status: 403 });
    return env.FOLLOW.get(env.FOLLOW.idFromName('show')).fetch(request);
  },
};

export class Follow extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.up = null;        // the line to the relay
    this.opening = false;
    this.fails = 0;
    this.heard = 0;
    this.laptops = 0;
    this.snap = null;
    this.video = null;
    this.last = '';
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch() {
    if (this.ctx.getWebSockets().length >= MAX_GUESTS) return new Response('full', { status: 503 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    if (this.snap) this.send(server, this.message());
    if (!this.up) this.ctx.waitUntil(this.connect());
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + CHECK_MS);
    return new Response(null, { status: 101, webSocket: client });
  }

  send(ws, m) { try { ws.send(m); } catch (e) { /* leaving */ } }

  on() { return !!this.up && this.laptops > 0; }

  message() {
    const now = Date.now();
    const slide = slideFor(this.snap.state);
    const on = this.on();
    const v = this.video && { t: Math.round(videoTime(this.video, now) * 10) / 10, paused: this.video.paused || !on };
    return JSON.stringify({ on, idle: !on && now - (this.snap.seenAt || 0) > IDLE_MS, slide, video: v });
  }

  // Sends when the slide, the connection or the video's play state changed; not for each progress tick.
  update(force) {
    if (!this.snap) return;
    const key = JSON.stringify([this.on(), slideFor(this.snap.state)]);
    if (!force && key === this.last) return;
    this.last = key;
    const m = this.message();
    for (const ws of this.ctx.getWebSockets()) this.send(ws, m);
  }

  async connect() {
    if (this.up || this.opening) return;
    this.opening = true;
    try {
      // A try that hangs must not block the next one
      // Two ways to the relay, taken in turn: the direct link to the photo Worker, then its public
      // address. In testing a direct link once went dead and stayed dead.
      const up = { headers: { Upgrade: 'websocket' } };
      let late;
      const r = await Promise.race([
        this.fails % 2 ? fetch(this.env.RELAY_URL, up) : this.env.PHOTO.fetch(this.env.RELAY_URL, up),
        new Promise((_, no) => { late = setTimeout(() => no(new Error('no answer')), CONNECT_MS); }),
      ]).finally(() => clearTimeout(late));
      const ws = r.webSocket;
      if (!ws) throw new Error('relay answered ' + r.status);
      ws.accept();
      ws.addEventListener('message', (e) => this.hear(ws, e.data));
      const gone = (e) => { if (e && e.code === 4003) console.error('the relay refused ADMIN_PASSWORD'); this.fails++; this.drop(ws); };
      ws.addEventListener('close', gone);
      ws.addEventListener('error', gone);
      this.up = ws;
      this.heard = Date.now();
      ws.send(JSON.stringify({ type: 'auth', password: this.env.ADMIN_PASSWORD || '', role: 'remote', name: 'Guest phones' }));
    } catch (e) {
      console.error((this.fails % 2 ? 'public' : 'direct') + ' link to the relay: ' + e.message);
      this.fails++;
    } finally { this.opening = false; }
  }

  drop(ws) {
    if (this.up !== ws) return;
    this.up = null;
    this.laptops = 0;
    try { ws.close(1000, 'bye'); } catch (e) { /* gone */ }
    this.update();
  }

  hear(ws, data) {
    if (this.up !== ws || typeof data !== 'string') return;
    this.fails = 0;
    this.heard = Date.now();
    let m;
    try { m = JSON.parse(data); } catch (e) { return; }
    if (m.type === 'presence') { this.laptops = Number(m.laptops) || 0; this.update(); }
    else if (m.type === 'state' && m.state) {
      this.snap = { state: m.state, video: m.video, seenAt: Number(m.seenAt) || Date.now() };
      const v = videoFor(this.snap, slideFor(m.state));
      const moved = videoMoved(this.video, v);
      this.video = v;
      this.update(moved);
    }
  }

  // Every 10 s while a guest is here: is the line to the relay still good?
  async alarm() {
    if (!this.ctx.getWebSockets().length) {
      if (this.up) this.drop(this.up);
      return;
    }
    await this.ctx.storage.setAlarm(Date.now() + CHECK_MS);
    if (this.up && Date.now() - this.heard > QUIET_MS) { this.fails++; this.drop(this.up); }
    if (this.up) this.send(this.up, '{"type":"ping"}');
    else await this.connect();
  }

  webSocketMessage() { /* guests only listen */ }
  webSocketClose(ws, code) { try { ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye'); } catch (e) { /* gone */ } }
  webSocketError() {}
}
