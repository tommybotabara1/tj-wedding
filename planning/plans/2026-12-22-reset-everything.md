# Reset everything Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A wedding-day-locked "Reset everything" action on the Worker and a button for it on the control page's Everything tab.

**Architecture:** New `reset-all` entry in `ACTIONS` (workers/photo-upload/src/admin.js) that trashes entries in passes of `CLEAR_BATCH` like `practice-clear`, then resets moments/settings/votes/log in one batch. `state()` exposes `settings.resetLockedUntil` so the page can grey the button. Page: a card in docs/photos/control/everything.js and a pass loop in control.js.

**Tech Stack:** Cloudflare Worker + D1, vitest-pool-workers; plain ES-module page.

**Spec:** planning/specs/2026-12-22-reset-everything-design.md

## Global Constraints
- Lock window: `opens - 6 h <= now < opens + 30 h`, `opens = CONTEST_OPENS_AT` (2026-12-26T16:00:00Z); refusal is 409 `wedding-day`; no `force`.
- Passes of `CLEAR_BATCH` (6) entries per call.
- After the last pass: moments `entries`/`[]`/`null`; screen `{"mode":"wall"}`; contest `auto`; skip_check `0`; practice `0`; snapshot `''`; votes and log empty, then act() logs one line `Reset everything`.

## Review Focus
- A trash that fails: a practice row stays and is retried next pass; a real row is marked removed anyway (same as Remove).
- Reset while practice is on: practice rows deleted, practice off.
- Mid-reset log lines ("Reset: N photos left") are gone after the final pass.
- Lock edges: refused at opens-6h, opens, opens+30h-1; allowed at opens-6h-1 and opens+30h.
- Page: the Reset button stays disabled until RESET (any case, trimmed) is typed.

---

### Task 1: Worker `reset-all`

**Files:** Modify `workers/photo-upload/src/admin.js`, `workers/photo-upload/src/store.js`; Test `workers/photo-upload/test/admin.test.js`

**Interfaces:** Produces `POST /admin/act {action:'reset-all'}` → state plus `resetting: {remaining}` while photos remain; `state().settings.resetLockedUntil: number|null` (ms of opens+30h while locked).
Store: `resetEntries(db, limit=-1)` (rows `removed_at IS NULL OR practice = 1`, oldest first), `resetContest(db)` (the one-batch reset).

- [ ] Tests: full reset (real + practice entries, revealed moment, votes, screen winner, skip on, contest open → all reset, every drive/copy id trashed, log = 1 line by Maya); passes of 6 (15 entries → remaining 9, 3, then done); failed practice trash retried; lock edges (above) and `resetLockedUntil` in state.
- [ ] Run `npx vitest run test/admin.test.js` → new tests fail.
- [ ] Implement; share the lock check with `practice-start` via `weddingDay(env, now)`.
- [ ] Run the whole suite `npx vitest run` → all pass. Commit.

### Task 2: Control page card

**Files:** Modify `docs/photos/control/everything.js`, `docs/photos/control/control.js`, `docs/photos/control/index.html` (CSS for `.reset`, `.confirm-in`)

- [ ] Card under Practice with the mockup's copy; states ready / type RESET / working count / locked (`Back from <date>, <time>.` from `resetLockedUntil`).
- [ ] `resetAll` loop in control.js like `clearPractice` (stop on stall), note `Everything reset. The wall is empty.`; 409 `wedding-day` note names the action.
- [ ] Check in the browser against the local Worker (`wrangler dev`) or a stubbed state; screenshot at 375 px. Commit.
