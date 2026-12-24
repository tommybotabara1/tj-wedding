# Light the Lanterns: leaderboard and tracker (approved 2026-12-25)

**Why.** Six prizes: the first five guests to light a row, and the guest with the most lanterns by the end of the program. Cards used to live only on each phone, so nothing could rank them.

**Decided by Tommy.** Shown on the LED wall. The first five appear there with no stage announcement; the most lanterns is announced at 24A. Mockups and the rules below approved Dec 25.

**Rules**
- Ranked from what the server received (`entries.square`, `entries.done_at`), never from what a phone claims.
- A row is five in a line in any direction. The free centre square helps a row but isn't counted, so the most is 24.
- Six different winners: a phone in the first five can't also win most lanterns. One prize per phone, whatever names it used.
- Ties on lanterns: whoever reached that number first.
- **Give prize** locks a guest into their spot. Until then, removing a photo darkens its square and the ranking follows.
- **Close the game** stops counting; the LED wall then hides the lantern counts until **Reveal**.
- Practice entries only rank during practice; practice-clear puts the real game back. Reset everything clears it.

**Approaches.** (1) Server ranks from uploads: picked. (2) Phones report their own scores: quicker, easy to fake. (3) Coordinator types scores: no tracking needed, too much work on the night. If the internet fails, she checks phones, as the script says.

**Parts**
- Worker: migration 0003, `src/lanterns.js` (pure ranking), `POST /lanterns` (a phone asks its place), `/screen` modes `lanterns` and `lanterns-winner`, admin actions `lantern-give`, `lantern-ungive`, `lantern-close`, `lantern-reopen`, `lantern-reveal`, and `POST /admin/lantern` (one card's photos).
- Pages: `card/` (sends the square, shows the place), `screen/` (two views), `control/` (Lanterns tab).

**Going live.** Migration, then Worker, then pages; each needs Tommy's OK. Practice locks Dec 26, 6:00 PM.

## Row alert and big-screen check (mockup approved 2026-12-25)

**Why.** Nothing told the coordinator that a row was lit, and nobody checks whether a photo matches its square (Gemini only screens for the wall). Tommy wants the room to verify it on the LED wall.

- The control page shows a bar on every tab, with a sound and a buzz, while it is open: Check, then Show on big screen, Something doesn't match (remove a photo) or Later (this phone only; Check row stays on the Lanterns tab).
- LED: a warm flash with the name, the row's photos uncropped with their prompts, "Do the photos match?". **Confirm and give prize** turns it into "Winner number N of 5" for 15 s, then whatever was up before returns.
- Never automatic: the coordinator taps first, so it can't interrupt a program item or show an unsuitable photo. It needs a photo wall cue on the LED show. A check beats a voting turn.
- A check ends by itself if its row goes dark. The first row finished is the one shown, with the newest photo of each square.
- Worker: screen modes `lanterns-check` and `lanterns-row` (`screenNow` in `src/lanterns.js`), actions `lantern-check` and `lantern-check-off`, `line` on each first-five row. No migration. Deploy the Worker before the pages.
