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
