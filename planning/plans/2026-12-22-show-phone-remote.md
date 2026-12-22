# Show phone remote Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Drive the LED show's booth laptop from a phone through an instant WebSocket relay on the photo Worker.

**Architecture:** Durable Object `ShowRelay` (one instance, name `show`) at `GET /show/ws` relays laptop state to phones and phone commands to laptops. The laptop control page stays the brain; a new `remote.html` mirrors it.

**Tech Stack:** Cloudflare Workers + SQLite Durable Objects (hibernation API), vitest-pool-workers; plain JS pages.

**Spec:** planning/specs/2026-12-22-show-phone-remote-design.md

## Global Constraints
- Auth = first message `{type:'auth', password, role, name}` vs `ADMIN_PASSWORD`; close 4003 on failure. Never in the URL.
- Messages > 4096 chars dropped. More than 40 open sockets → new upgrades refused (429).
- Commands whitelisted: next, prev, go(i, step), black, mono, video(v: play|pause|restart|back|fwd|voldown|volup), music(m: play|pause|next|fade|voldown|volup).
- The show must behave exactly as today when the relay is unreachable.

## Review Focus
- Phone opens before the laptop: sees "not connected", buttons off, then comes alive when the laptop joins.
- Laptop drops (Wi-Fi blip): phones see laptops 0 within seconds; laptop reconnects by itself.
- Two phones + booth pressing at once: newest press wins; no echo loops.
- Wrong or changed password on a phone: back to the gate with a plain message.
- Video/music status keeps moving on the phone while playing (laptop sends every 2 s).

---

### Task 1: Relay on the Worker
**Files:** Create `workers/photo-upload/src/showrelay.js`, `workers/photo-upload/test/showrelay.test.js`; Modify `src/index.js` (route before the guest password; export class), `wrangler.toml` (binding `SHOW`, migration `v1-show` `new_sqlite_classes`).
**Produces:** wire protocol in the spec (`presence`, `state`, `cmd`, `nolaptop`, `pong`).
- [ ] Tests: bad password closes 4003; message before auth closes; laptop state reaches phone and is replayed to a phone that joins later; phone cmd reaches laptop with only whitelisted fields; unknown cmd dropped; no laptop → `nolaptop`; presence counts on join/leave; oversize ignored; laptop can't send cmd, phone can't send state.
- [ ] Fail, implement, pass; full suite green; commit.

### Task 2: Laptop control page
**Files:** Modify `docs/show-r8m3/control.js`, `index.html` (badge + "Phone remote" password link), bump `?v=`.
- [ ] Connect when a password is saved (`tj-show-remote-pw`), reconnect with backoff (1, 2, 5, 10 s), send state on every paint + every 2 s while video/music plays; apply cmds via `go`, `vcmd`, music functions. Badge "Phone remote · N phones" / "Phone remote off".
- [ ] Commit.

### Task 3: Phone page
**Files:** Create `docs/show-r8m3/remote.html`, `docs/show-r8m3/remote.js`.
- [ ] Gate (password + name), the five mockup states, wake lock, 0.6 s double-tap guard, jump confirm sheet.
- [ ] Commit.

### Task 4: End to end
- [ ] `wrangler dev` locally; laptop page + phone page (375 px) against it: next/back/jump/black/mono, video and music commands, laptop disconnect/reconnect, wrong password. Screenshots. Retest the show's cue list stepping on the laptop.
