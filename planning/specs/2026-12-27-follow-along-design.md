# Follow along: the LED wall on guests' phones

Approved by Tommy from the phone mockup, Dec 27, 2026 ("Build it"). Publishing is a separate OK.

**Why:** the LED wall may be hard to see from some tables. The wall stays the main screen; this is a backup.

**Guest:** table QR -> `/photos/` -> "Follow along on this phone" (above the password card, no password) -> `/live/`.

**How:** booth control page -> show relay (`ShowRelay` in tj-photo-upload, unchanged) -> `workers/follow` (its own Worker, joins as one "remote", never sends a command) -> phones on `wss://live.tomyjeyan.com/ws`. The booth pack is unchanged. The phone remote badge counts one extra phone.

**Decisions**
- Slides live in the Worker (`slides.json`, built by `tools/build_follow_slides.mjs`) and go out one at a time, so nobody can read ahead.
- Civil wedding reveal (S15): phones get the plain logo, exactly like the cues around it. The build stops if the reveal's words get in.
- Videos: title and a Watch button; a small silent copy (`docs/live/media`) that follows the wall's clock. SDE and guest film: title only.
- Photo wall, voting, winners: "Look at the big screen" and a link to the photo page.
- Phones are told only about changes, not progress ticks.

**Approaches not taken:** streaming the wall itself (venue signal, delay); adding guests to the live relay (40-socket limit, and a change to the photo wall's server on the wedding day).

**Limits:** the relay passes a cue *number*, so the booth laptop must run the same cue list as `slides.json` (69 cues, booth pack of Dec 27 12:34 AM or newer). After any cue change: rebuild slides, deploy. Only one laptop should have the control page open with the phone remote on.

**Turn off:** remove the button from `docs/photos/index.html`, or `wrangler delete` in `workers/follow`.
