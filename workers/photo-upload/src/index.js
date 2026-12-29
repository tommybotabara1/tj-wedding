/**
 * Photo upload — upload.tomyjeyan.com
 *
 * Guests shoot a photo or video on tomyjeyan.com/photos and it lands in a
 * folder in the couple's Google Drive, with no Google sign-in for the guest.
 * The page talks only to this Worker; the Worker holds the couple's Google
 * permission and passes each file on to Drive in pieces.
 *
 *   GET  /ping                          → {ok, drive}            password + config check
 *   POST /start  {name,type,size,guest,device,moment} → {session, entry, key, moment}  opens a Drive upload
 *   PUT  /chunk  Content-Range, bytes   → {next} | {done,file}   one piece of it
 *   GET  /status?size=N (X-Upload-Session) → {next} | {done,file}  where it got to
 *   POST /copy   X-Entry, X-Entry-Key, jpeg → {ok}               the small copy of an entry
 *   POST /remove {entry,key}            → {ok}                   take an entry back
 *   GET  /contest?device=               → moments, phases, shortlists, winners, my votes
 *   POST /vote   {device,moment,entry}  → {ok, myVote}
 *   POST /lanterns {device,guest}       → {place, left, closed}  Light the Lanterns: this card's place
 *   GET  /screen                        → {mode, moment, wall, lanterns}  the big screen's feed (?board=1: lanterns always)
 *   GET  /gallery?from=N                → {items, next, total, top, lanterns, cards}  every photo, and the results
 *   GET  /card?id=N                     → {name, count, rowAt, prize, squares}  one Light the Lanterns card
 *   GET  /m/<id>/<copy|orig|thumb>?e=&s=      signed media link (no password header)
 *   GET  /admin/state, POST /admin/act  X-Admin-Password         the control page
 *   POST /admin/photos {list,moment,from} X-Admin-Password       its Photos tab: hidden, a moment's, or all
 *   GET  /admin/songs                   X-Admin-Password → {key}  opens the LED show's encrypted songs
 *
 * Since Dec 29, 2026 anyone may look and vote: /gallery, /card, /contest and
 * /vote need no password. Every other guest call (all of sending) carries the
 * guests' password in X-Photo-Password, checked
 * against the secret PHOTO_PASSWORD with the same forgiving match as the page
 * (capitals, spaces and a leading # don't matter). /m/ uses its signature and
 * /admin/ uses ADMIN_PASSWORD instead. A cron runs the Gemini checker every minute.
 *
 * Secrets, set by tools/photo_drive_setup.py / tools/photo_contest_setup.py (or
 * by hand with `npx wrangler secret put NAME`):
 *   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN
 *   DRIVE_FOLDER_ID    the folder originals go into (kept out of the public repo)
 *   COPIES_FOLDER_ID   the folder for the small copies the contest shows
 *   PHOTO_PASSWORD     what guests type, e.g. ToMyJeyan
 *   ADMIN_PASSWORD     the control page's own password
 *   MEDIA_KEY          signs the /m/ links
 *   SONGS_KEY          decrypts docs/show-r8m3/sound-pack/ (outputs/TJ Music Key.txt)
 *   GEMINI_API_KEY     the photo check
 * Vars (wrangler.toml):
 *   GEMINI_MODEL       default gemini-3.1-flash-lite
 *   CONTEST_OPENS_AT   2026-12-26T16:00:00Z (00:00 Dec 27 in the Philippines)
 * Local runs only: GOOGLE_TOKEN_URL, GOOGLE_UPLOAD_BASE, GOOGLE_API_BASE and
 * GEMINI_BASE point at test/standin.mjs (see .dev.vars.example).
 *
 * The code is split by job: http.js (CORS, errors, helpers), google.js (all
 * Drive calls), upload.js (the three upload endpoints). This file is the
 * router. Handlers reach the outside world only through `svc`, so tests can
 * swap Google in memory.
 */

import { Fail, corsHeaders, json, secretMatches } from './http.js';
import { makeGoogle, configured } from './google.js';
import * as upload from './upload.js';
import * as entries from './entries.js';
import * as pub from './public.js';
import { serveMedia } from './media.js';
import { makeGemini } from './gemini.js';
import { runCron } from './checks.js';
import * as admin from './admin.js';
import { myPlace } from './lanterns.js';
import { adminCards } from './cards.js';

export function makeSvc(env) {
  return {
    db: env.DB,
    google: makeGoogle(env),
    gemini: makeGemini(env),
    now: () => Date.now(),
  };
}

// What a guest can do without the password: see the photos, and vote.
const OPEN = new Set(['GET /gallery', 'GET /card', 'GET /contest', 'POST /vote']);

export async function handle(request, env, ctx, svc) {
  const origin = request.headers.get('Origin') || '';
  const path = new URL(request.url).pathname;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  try {
    // The LED show's phone remote: a WebSocket to the relay, which checks the
    // control password itself in the first message (never in the URL).
    if (path === '/show/ws') {
      const name = new URL(request.url).searchParams.get('relay') || 'show';
      if (!/^[a-z0-9-]{1,20}$/.test(name)) throw new Fail(400, 'bad-request');
      return await env.SHOW.get(env.SHOW.idFromName(name)).fetch(request);
    }

    // Signed media links carry their own proof, so they skip the password.
    if (path.startsWith('/m/') && request.method === 'GET') return await serveMedia(request, env, svc, ctx);

    // The control page has its own password and doesn't need the guests'.
    if (path.startsWith('/admin/')) {
      await admin.requireAdmin(request, env);
      const origin2 = new URL(request.url).origin;
      if (path === '/admin/state' && request.method === 'GET') return json(await admin.state(env, svc, origin2), 200, origin);
      if (path === '/admin/act' && request.method === 'POST') return json(await admin.act(request, env, svc, origin2), 200, origin);
      if (path === '/admin/lantern' && request.method === 'POST') return json(await admin.lanternPhotos(request, env, svc, origin2), 200, origin);
      if (path === '/admin/cards' && request.method === 'POST') return json(await adminCards(request, env, svc, origin2), 200, origin);
      if (path === '/admin/photos' && request.method === 'POST') return json(await admin.photos(request, env, svc, origin2), 200, origin);
      if (path === '/admin/songs' && request.method === 'GET') {
        if (!env.SONGS_KEY) throw new Fail(503, 'not-configured');
        return json({ key: env.SONGS_KEY }, 200, origin);
      }
      throw new Fail(404, 'not-found');
    }

    // Looking and voting are open to anyone; everything else needs the password.
    if (!OPEN.has(request.method + ' ' + path)
      && !(await secretMatches(request.headers.get('X-Photo-Password'), env.PHOTO_PASSWORD))) {
      throw new Fail(403, 'password');
    }

    if (path === '/ping' && request.method === 'GET') {
      if (!configured(env)) return json({ ok: true, drive: false }, 200, origin);
      await svc.google.token(); // proves the Google permission still works
      return json({ ok: true, drive: true }, 200, origin);
    }

    if (!configured(env)) throw new Fail(503, 'not-configured');

    if (path === '/start' && request.method === 'POST') return json(await upload.start(request, env, svc), 200, origin);
    if (path === '/chunk' && request.method === 'PUT') return json(await upload.chunk(request, env, svc), 200, origin);
    if (path === '/status' && request.method === 'GET') return json(await upload.status(request, env, svc), 200, origin);

    if (path === '/copy' && request.method === 'POST') return json(await entries.saveCopy(request, env, ctx, svc), 200, origin);
    if (path === '/remove' && request.method === 'POST') return json(await entries.removeEntry(request, env, svc), 200, origin);
    if (path === '/mine' && request.method === 'POST') return json(await entries.checkMine(request, env, svc), 200, origin);

    if (path === '/contest' && request.method === 'GET') return json(await pub.contest(request, env, svc), 200, origin);
    if (path === '/vote' && request.method === 'POST') return json(await pub.vote(request, env, svc), 200, origin);
    if (path === '/lanterns' && request.method === 'POST') return json(await myPlace(request, env, svc), 200, origin);
    if (path === '/card' && request.method === 'GET') return json(await pub.lanternCard(request, env, svc), 200, origin);
    if (path === '/gallery' && request.method === 'GET') return json(await pub.gallery(request, env, svc), 200, origin);
    if (path === '/screen' && request.method === 'GET') return json(await pub.screen(request, env, svc), 200, origin);

    throw new Fail(404, 'not-found');
  } catch (err) {
    if (err instanceof Fail) {
      if (err.detail) console.log(err.code, err.detail);
      return json({ ok: false, error: err.code, ...err.extra }, err.status, origin);
    }
    console.log('unexpected', err && err.stack);
    return json({ ok: false, error: 'unexpected' }, 502, origin);
  }
}

export { ShowRelay } from './showrelay.js';

export default {
  async fetch(request, env, ctx) {
    return handle(request, env, ctx, makeSvc(env));
  },

  // Every minute: retry checks and small copies that didn't happen the first time.
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(runCron(env, makeSvc(env)));
  },
};
