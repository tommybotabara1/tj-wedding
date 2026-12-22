# Reset everything on the photo contest control page

Approved by Tommy on 2026-12-22 (phone mockup `.tmp/mock/reset-everything.png`).

## Why
After a test or rehearsal, Tommy wants to put the wall back to a clean start
from his phone, without asking Claude to reset the database by hand (as was
done on 2026-12-22).

## What it does
One `reset-all` action on the Worker (`POST /admin/act`):
- removes every entry that isn't removed yet (practice ones included): files to
  the Drive bin via `trashEntry`, the same path as Remove;
- puts all six moments back to `entries`, no shortlist, no winner;
- screen back to `wall`; contest `auto`; skip-check off; practice off, snapshot empty;
- deletes all votes and the whole log, then logs one "Reset everything" line.

Works in bounded passes like `practice-clear` (a few photos per call); the reply
carries `resetting: { remaining }` until the photos are done, and the
moments/settings/log reset happens on the pass that finds none left.

## Guard rails
- Refused (409 `wedding-day`) from 6 h before `CONTEST_OPENS_AT` to 30 h after,
  the same window as practice; no `force` override.
- The page asks the operator to type RESET before the button runs.
- The button is disabled, with "Back from Dec 28, 6:00 AM", in that window.

## Page
New "Reset everything" card on the Everything tab, under Practice: the five
states in the mockup (ready, type RESET, working with a count, done toast,
wedding-day locked).

## Approaches considered
- Server action (picked): one tap does it all; needs a Worker deploy.
- Page-only, chaining existing actions: can't reset revealed moments or the log.
- A local script for Claude to run: doesn't give Tommy a button.
