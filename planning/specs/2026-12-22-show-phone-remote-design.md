# Phone remote for the LED show

Status: draft for Tommy's approval, 2026-12-22. Mockup: `.tmp/mock/show-remote.png`.

## Why
Tommy doesn't fully trust the tech-booth supplier to run the LED show. He wants
to watch what the booth is doing and step in from his phone, mostly himself
(glancing between moments, often on stage), with Rom D. Fronda Jr. as the
backup if Tommy can brief him.

## Goals
- From a phone, anywhere with internet: see what's on the LED now and next;
  Next / Back; Black screen / Monogram; jump to any cue (asks first); video
  play/pause, restart, ±10 s, volume; music pause/play, next song, fade out,
  volume.
- A tap reaches the laptop in under half a second (Tommy chose the instant
  connection over 1–2 s polling).
- Readable at a glance; simple enough to hand to Rom in five minutes.

## Non-goals
- The phone doesn't replace the laptop. Music and the screen window stay on
  the booth laptop; the phone only sends the same commands the laptop's own
  buttons do.
- No live picture of the LED on the phone (possible later), no loading files
  from the phone.

## Anti-goals (a failure even if it works)
- The show stops working, or behaves differently, when the internet is down.
- Anyone with the link can drive the LED.
- A pocket tap jumps the show to the wrong place.

## Approaches considered
1. **Instant connection: a Cloudflare Durable Object holding WebSockets on the
   photo Worker (picked by Tommy).** Under 0.5 s; phone mirrors the laptop's
   real state. New server piece, so it gets its own tests and a laptop+phone
   trial before Dec 27.
2. Taps saved in D1, laptop checks every second: only parts already live, but
   1–2 s lag each way.
3. Outside real-time service: new account, keys in a public repo, another
   thing to go down. Ruled out.

## How it works
- **Server** (`workers/photo-upload`): new Durable Object class `ShowRelay`
  (SQLite-backed, one instance by name `show`) behind `GET /show/ws`
  (WebSocket upgrade), using the hibernation API.
  - First message must be `{type:'auth', password, role:'laptop'|'remote', name}`;
    the password is the photo control password (`ADMIN_PASSWORD`, checked with
    `secretMatches`). Not sent in the URL. Wrong password → close 4003.
  - Laptop → server: `{type:'state', state:{i,step,black,mono}, at, video, music}`
    (`video` = `{id,t,d,paused,ended,err}` or null; `music` = `{title,paused,t,d,err,vol}`
    or null). The server keeps the latest copy and passes it to every phone.
  - Phone → server: `{type:'cmd', cmd, ...}` with `cmd` one of `next`, `prev`,
    `go` (`i`, `step`), `black`, `mono`, `video` (`v`: play|pause|restart|seek±|vol±),
    `music` (`m`: play|pause|next|fade|vol±). Passed to the laptop(s) only. No
    laptop connected → the phone gets `{type:'nolaptop'}`.
  - On connect and whenever someone joins or leaves, everyone gets
    `{type:'presence', laptops, phones}`; a phone also gets the latest state
    and how old it is. Messages over 4 KB are dropped.
- **Laptop control page** (`docs/show-r8m3/index.html` + `control.js`): connects
  as `laptop` when it has the control password (asked once, kept on the
  laptop), reconnects on its own, sends its state after every change and every
  2 s while a video or song plays, and runs incoming commands through its
  existing `go()`, video and music functions. Header badge "Phone remote ·
  N phones". If the connection fails, nothing else on the page changes.
  Newest press wins, as it already does between two control pages.
- **Phone page** (`docs/show-r8m3/remote.html` + `remote.js`): password gate,
  loads the same `cues.js` / `lyrics.js` / `show.js` so it can name cues and
  lyrics slides itself; the five states in the mockup. Keeps the screen awake
  while open. Jumps ask "Put this on the LED now?"; Next/Back act at once but
  a second tap within 0.6 s is ignored.
- **Offline pack**: rebuilt with `tools/build_show_offline.py` so the laptop's
  local copy has the remote too (it works over file:// whenever the laptop is
  online).

## Constraints
- Wedding Dec 27; this lands after the Dec 20 freeze, so every show cue gets a
  retest pass on the laptop after the change.
- Public repo: no secrets in pages. The show lives at the obscure, noindexed
  `/show-r8m3/` path.
- Going live = Worker deploy (Durable Object migration) first, then push the
  pages, then rebuild the offline zip. Each needs Tommy's OK.

## Left to the builder
Reconnect timing, exact copy of status lines, how the laptop asks for the
password (small header link), test layout.
