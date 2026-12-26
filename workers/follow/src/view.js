/* What a guest's phone may see, worked out from the show relay's messages. Pure, so it can be tested alone. */
import SLIDES from './slides.json' with { type: 'json' };

const MONO = { k: 'mono' };
const WALL = { k: 'wall' };

/* The slide for a relay state. The relay's state carries the cue's number and
 * the cue ids' order is the show's own, so `ids` maps one to the other. */
const ids = Object.keys(SLIDES);
export function slideFor(state) {
  if (!state) return MONO;
  if (state.black || state.mono) return MONO;
  if (state.view) return WALL;
  const id = ids[state.i];
  const s = SLIDES[id];
  if (!s) return MONO;
  if (s.k !== 'lyrics') return s;
  const step = state.step | 0;
  if (step === 0) return { k: 'title', t: s.t, kick: 'Now performing', sub: s.sub };
  return { k: 'lyrics', t: s.t, lines: s.st[step - 1] || [] };
}

/* Where the wall's video is, when this phone's slide has a copy to play. */
export function videoFor(snap, slide) {
  const v = snap.video;
  if (slide.k !== 'video' || !slide.src || !v || v.id !== ids[snap.state.i] || v.err) return null;
  return { t: Number(v.t) || 0, d: Number(v.d) || 0, paused: !!(v.paused || v.ended), at: snap.seenAt || 0 };
}

export function videoTime(v, now) {
  if (v.paused) return v.t;
  const t = v.t + Math.max(0, now - v.at) / 1000;
  return v.d ? Math.min(t, v.d) : t;
}

/* Phones run their own clock between messages: tell them only about a play, a pause or a real jump. */
export function videoMoved(a, b) {
  if (!a || !b) return a !== b;
  return a.paused !== b.paused || Math.abs(videoTime(a, b.at) - b.t) > 1;
}
