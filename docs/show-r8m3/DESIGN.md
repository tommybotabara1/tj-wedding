---
name: TJ Reception Show
description: LED-wall show and booth control page for Tommy & Jeyan's reception (Dec 27, 2026), matched to the printed programs and the lantern invitation
colors:
  night-deep: "#050403"
  night: "#090706"
  dusk: "#1b1110"
  black: "#000000"
  moon: "#f4eddd"
  gold: "#d8bc82"
  rose-light: "#cf9a93"
  rose-deep: "#945a52"
  lantern-glow: "#ff9726"
  lantern-halo: "#bc4a12"
  pass-paper: "#f6efe2"
  pass-stub: "#efe4d1"
  pass-ink: "#2b2420"
  polaroid: "#f7f1e6"
  photo-wait: "#2a211d"
  qr-white: "#ffffff"
  control-bg: "#0b0908"
  control-panel: "#161210"
  control-panel-2: "#1f1916"
  control-live: "#e2533f"
  control-ok: "#7fb48a"
  control-video: "#dba49c"
  control-music: "#a9bd97"
  control-photo: "#dfc07f"
  control-slide: "#b9a999"
  control-live-row: "#a93728"
  control-black-on: "#c23f2d"
  control-live-text: "#f08b7b"
  control-live-ink: "#8f2b1e"
  control-scrollbar: "#54463c"
typography:
  display:
    fontFamily: "TJ Serif, Cormorant Garamond, Georgia, serif"
    fontSize: "150px"
    fontWeight: 400
    lineHeight: 1
  label:
    fontFamily: "TJ Serif, Cormorant Garamond, Georgia, serif"
    fontSize: "30px"
    fontWeight: 600
    letterSpacing: "0.42em"
  script:
    fontFamily: "TJ Script, Great Vibes, cursive"
    fontSize: "150px"
    fontWeight: 400
    lineHeight: 1.1
  lyric:
    fontFamily: "TJ Serif, Cormorant Garamond, Georgia, serif"
    fontSize: "72px"
    fontWeight: 400
    lineHeight: 1.3
  control:
    fontFamily: "Montserrat, Segoe UI, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.4
  scale:
    c11: "11px"
    c12: "12px"
    c13: "13px"
    c14: "14px"
    c18: "18px"
    s20: "20px"
    s22: "22px"
    s24: "24px"
    s26: "26px"
    s28: "28px"
    s30: "30px"
    s36: "36px"
    s40: "40px"
    s46: "46px"
    s52: "52px"
    s56: "56px"
    s58: "58px"
    s60: "60px"
    s64: "64px"
    s70: "70px"
    s72: "72px"
    s96: "96px"
    s108: "108px"
    s110: "110px"
    s112: "112px"
    s118: "118px"
    s120: "120px"
    s124: "124px"
    s130: "130px"
    s150: "150px"
    s170: "170px"
    s200: "200px"
rounded:
  none: "0"
  xs: "3px"
  sm: "5px"
  sm2: "6px"
  md: "8px"
  md2: "10px"
  md3: "12px"
  card: "14px"
  tile: "26px"
  panel: "28px"
  pass: "36px"
  full: "9999px"
spacing:
  gutter: "140px"
  block: "90px"
---

# Design System: TJ Reception Show

This file governs `docs/show-r8m3/` only: the LED wall (`screen.html`) and the booth
control page (`index.html`). The repo-root `DESIGN.md` describes the retired cream
invitation and does not apply here.

## 1. Overview

**North star: "The printed program, lit up at night."**

The wall carries the same identity as the paper programs on every table: the gold TJ
monogram with its dove and heart-trail plane, Cormorant Garamond, and Great Vibes script.
These sit on the night sky of the lantern invitation (tomyjeyan.com). Guests should feel
the program in their hands come alive on the wall.

The wall is a 1920 x 1080 stage scaled to the screen and read from across a banquet hall.
Text is big, high contrast and short. Ornament comes from light: lanterns, the glowing
monogram, soft gold. It never comes from more words.

## 2. Colors

A night palette: near-black browns, moon-cream text, one gold, and lantern amber for light.

- **Night Deep / Night / Dusk** (#050403, #090706, #1b1110) make the stage gradient.
  **Black** (#000000) is the video stage and the blackout layer, plus dark text shadows,
  which use black at low alpha.
- **Moon** (#f4eddd) is all main text. At 78% alpha it is the secondary text (subtitles, credits).
- **Gold** (#d8bc82) is the accent: kickers, the ampersand, the hashtags, rules. It also
  stands in for the print's gold (#b4824c), which is too dark to read on a black LED wall.
- **Rose Light / Rose Deep** (#cf9a93, #945a52) are small warm accents: the heart trail,
  the boarding-pass labels, the photo-hunt number dots.
- **Lantern Glow / Halo** (#ff9726, #bc4a12) are light only: the lantern sky, the halo at
  the top of the stage, and text glows. They are never used as a text colour.
- **Pass Paper / Stub / Ink, Polaroid, Photo Wait, QR White** belong to the "printed objects"
  shown on the wall: the boarding-pass card, the polaroid on the civil-wedding reveal, the
  white tile behind the QR code (it must stay white so phones can scan it).
- **Control BG / Panel / Live / OK** belong to the booth control page only. Red marks the
  live cue, green marks a connected screen. Its colour code (`panels.css`): rose = video,
  sage = music and lyrics, gold = photo game, taupe = plain slides, cream = Next, red = live on
  the wall or Black.

## 3. Typography

Same faces as the printed reception program and missalette, served from `fonts/` so the
wall needs no internet.

- **TJ Serif = Cormorant Garamond** (Light 300, Regular 400, Italic, SemiBold 600). It is
  used for titles (96–200px), names (46–60px), lyrics (72px) and italic subtitles (58–64px).
  Small caps labels (kickers, captions, roles) use SemiBold 600 at 18–30px with 0.3–0.5em
  tracking, as the program does for "WEDDING RECEPTION PROGRAM". Regular weight is too thin
  at that size on an LED wall.
- **TJ Script = Great Vibes**. It is used only for the couple's names and "Cheers. Music. Dance.".
  Never use it for anything a guest must read quickly.
- **Hashtags** **#SoaringWithTJ** and **#ToMyJeyan** are always shown together, in gold
  Cormorant SemiBold at 36–44px with light tracking. Tommy asked for them smaller and not in script.
- **Montserrat** is for the control page only. That page is a dense operator console
  (11–26px), not guest-facing.

The type sizes are stage pixels on the 1920 x 1080 canvas. The full list is in `typography.scale`.

## 4. Light, depth and motion

- **The lantern sky** is a canvas behind every slide. It has three depths of paper sky
  lanterns, drawn like the invitation's lanterns (amber paper, ribs, dark crown and base,
  flame). Far ones are tiny glows and near ones are large and slow. Each cue sets an
  energy level (how many fly and how fast). The grand entrance, the civil-wedding reveal,
  the surprise number and the party send a release wave up from the bottom.
- **Glow is the concept, not decoration.** Zero-offset amber text shadows and the monogram's
  halo stand for lantern light falling on the letters, the same choice as the invitation.
- **The monogram** (`logo.js`, extracted from the program PDF's vector art by
  `tools/reception_program/build_logo.py`) writes itself in once when its slide appears:
  three pen strokes in calligraphy order (swoosh and crossbar, T stem, J) trace over a faint
  17% gold ghost of the letters while the dove fades in. From then on it stays fully lit and
  never dims or blinks. An 11 s loop of light plays over it: a glint retraces the swoosh, the T
  and the J; the plane flies out of the swoosh, loops the heart drawing the pink trail and lands;
  a gold shine sweeps across; the plane takes off and the trail wipes away. A soft halo behind
  it only breathes in opacity. The ghost and halo are static layers painted once (there is no
  animated CSS filter, which repainted every frame). The dove's bob, wing flutter and leaf sway
  run continuously.
- **Slides crossfade** over 1 s. Lyrics crossfade per stanza. Photo backgrounds use slow
  Ken Burns. `?still` turns every animation off and shows each piece in its final state,
  for the review PDF.
- Shadows on the printed objects (boarding pass, polaroid, QR tile) are long and soft.

## 5. Components

- **Monogram / standby**: the animated logo, "Tommy & Jeyan" in script, then both hashtags.
  The entrance variant has a smaller logo, larger names and a gold rule.
- **Title**: a gold SemiBold caps kicker, a Cormorant title, an italic subtitle, a gold
  hairline rule. Variants: boarding pass, credits grid, speaker, surprise, party
  (script subtitle), final (small logo, script names, hashtags).
- **Names**: the entourage and sponsors, in pairs with a gold ampersand. All principal
  sponsors share one screen: the two ninangs first, then the nine couples (dense layout, 48px).
- **QR**: the white QR tile with the photo-hunt moments as numbered rose dots.
- **Lyrics**: one stanza at a time near the bottom third, with the song name small at the top.
  Only EL YOU has lyrics. The `J:`, `T:`, `B:` singer tags and `# label` lines in `lyrics.js`
  show on the control page only; the wall shows plain moon-coloured lyrics.
  While either EL YOU track plays, the slides follow the song by themselves: the line being
  sung is full strength and the others sit at 42% (`times` in `lyrics.js`).
- **Video**: a full-bleed player. When no file exists yet, a dashed-gold placeholder card
  names the file to add.
- **Party loop**: Ken Burns album photos dimmed to 42%, under "Cheers. Music. Dance." and
  the hashtags.
- **Control page**: the cue list grouped by program item, a live preview, the video panel, the
  music and the lyrics stanza buttons, as panels in three columns that move and resize after
  "Move panels" is pressed (`panels.js`, saved per laptop). Next/Back, Black, Monogram, Photo wall
  and Leaderboard sit in a bar that is always on screen.

## 6. Do's and Don'ts

**Do**
- Match the printed programs: the same monogram, the same two fonts, both hashtags together.
- Keep every line readable from the back of the hall: 46px minimum for guest text and
  SemiBold for small caps.
- Let light carry the mood: lanterns and glow, not extra copy or extra colours.
- Keep the show working offline (local fonts, local images, file:// safe).

**Don't**
- Don't use the print's darker gold or green for text on the wall. They disappear on an LED panel.
- Don't put script on anything longer than a name, a hashtag or a three-word line.
- Don't add a third font, or a hue beyond gold and rose, for guest-facing slides.
- Don't type out cover-song lyrics in the repo. The couple pastes them into `lyrics.js`.
