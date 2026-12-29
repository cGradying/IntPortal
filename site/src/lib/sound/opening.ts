// Spec 080 C11, C12: what the phone opening sounds like. Every part starts at once, with what is seen, not on the
// next beat. It is played by the theme's own glass, in its room and under its ceiling (theme.ts), and in its key.

/** The low note under the breath: the fifth, in two octaves. It pulls to F, and the hit brings F. */
export const PULL = [36, 48];
/** The air rings on the same notes, high up. */
export const SING = [72, 79, 84, 88];
/** The glass in the breath climbs the chord without its root, for the same reason. */
export const RISE = [60, 64, 67, 69, 72, 76, 79, 81, 84];
/** F with its 7th and 9th, wide open: the note, and where it stands, -1 left to 1 right. */
export const CHORD: [number, number][] = [[53, 0], [60, -0.35], [64, 0.35], [67, -0.6], [69, 0.6], [76, -0.85], [79, 0.85], [84, 0]];
/** The app's parts climb the same chord. */
export const PARTS = [65, 67, 69, 72, 76, 79, 81, 84, 88, 91];
/** What a grain rings on, far above everything else. */
export const TILES = [96, 100, 101, 103, 105, 108];
/** So many bubbles are heard at once. The rest fall silently. */
export const CROWD = 9;
/** The held moment before the portal opens, in seconds. */
export const HUSH = 0.09;

/** What is heard in it, in the page's time: a moment is drawn first, so it all starts this much late. */
const LEAD = 0.012;
/** The breath is written down in steps this long. It can turn at any of them. */
const KNOT = 0.025;
const ATTACK = 0.06;

type Tools = {
  gain(v: number, next: AudioNode): GainNode;
  filter(type: BiquadFilterType, f: number, q: number, next: AudioNode): BiquadFilterNode;
  tone(type: OscillatorType, f: number, next: AudioNode, loud: number, at: number, rise: number, fall: number, to?: number): void;
  glass(note: number, next: AudioNode, loud: number, at: number, fall?: number): void;
  hz(note: number): number;
  hiss: AudioBuffer;
  /** Straight to the ear, and into the room. */
  dry: AudioNode;
  wet: AudioNode;
};
/** How far the breath has come, 0 to 1, at a time. */
type Way = (t: number) => number;
type Breath = {
  start: number;
  /** From here on it is dying away, and can't be turned any more. */
  hush: number;
  way: Way;
  moves: [AudioParam, (u: number) => number][];
  sources: AudioScheduledSourceNode[];
  /** It lets the breath in and out. */
  mouth: GainNode;
  /** What is played in it goes round with it. */
  round: AudioNode;
  /** The next note, when the last one was, and how far that has been looked for. */
  note: number;
  last: number;
  seen: number;
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** When the `n`th note of the breath sounds, as a part of it: each comes sooner after the last. */
export const when = (n: number) => (0.94 * (1 - 0.8 ** (n + 0.4))) / (1 - 0.8 ** (RISE.length - 0.6));

/** From `u` at time `a`, moving at `v` a second, to 1 at time `b`, with no corner in it. */
export function glide(a: number, b: number, u: number, v: number): Way {
  const long = Math.max(KNOT, b - a);
  const far = 1 - u;
  const v0 = clamp(v * long, 0, 3 * far);
  return (t) => {
    const x = clamp((t - a) / long);
    return u + v0 * x * (1 - x) ** 2 + far * (x * x * (3 - 2 * x) + x * x * (x - 1));
  };
}

/** One bubble coming apart, made once and kept: a few fine grains, each a tile or a bit of sand. */
function crumb(ctx: BaseAudioContext, hz: Tools["hz"]) {
  const rate = ctx.sampleRate;
  const b = ctx.createBuffer(1, Math.floor(rate * 0.16), rate);
  const d = b.getChannelData(0);
  const many = 5 + Math.floor(Math.random() * 5);
  for (let g = 0; g < many; g++) {
    const start = g ? Math.random() ** 1.4 * 0.11 : 0;
    const loud = (1 - start / 0.16) * (0.4 + 0.6 * Math.random());
    const w = 2 * Math.PI * hz(TILES[Math.floor(Math.random() * TILES.length)]);
    const sand = 0.55 + 0.45 * Math.random();
    const fall = 0.0015 + 0.0035 * Math.random();
    for (let i = Math.floor(start * rate), k = 0, soft = 0, low = 0; i < d.length && k < fall * 9 * rate; i++, k++) {
      const t = k / rate;
      soft += (Math.random() * 2 - 1 - soft) * 0.6;
      low += (soft - low) * 0.25;
      d[i] += loud * Math.min(1, t / 0.0006) * Math.exp(-t / fall) * (sand * (soft - low) * 1.6 + (1 - sand) * Math.sin(w * t));
    }
  }
  return b;
}

export function opening(ctx: BaseAudioContext, { gain, filter, tone, glass, hz, hiss, dry, wet }: Tools) {
  /** Nodes made for one sound go with it. */
  const free = (last: AudioScheduledSourceNode, nodes: AudioNode[]) => last.addEventListener("ended", () => nodes.forEach((n) => n.disconnect()));
  const pan = (x: number, next: AudioNode) => {
    const p = ctx.createStereoPanner();
    p.pan.value = x;
    p.connect(next);
    return p;
  };
  const air = (next: AudioNode, at: number) => {
    const n = ctx.createBufferSource();
    [n.buffer, n.loop] = [hiss, true];
    n.connect(next);
    n.start(at, Math.random() * hiss.duration);
    return n;
  };
  const bus = (send: number) => {
    const b = gain(1, dry);
    b.connect(gain(send, wet));
    return b;
  };

  const dust = bus(0.1);
  const crumbs = Array.from({ length: 12 }, () => crumb(ctx, hz));
  let crumbled = 0;
  let falling: number[] = [];

  const breathing = bus(0.4);
  let breath: Breath | null = null;

  const portal = bus(0.75);
  /** The last hit: it is damped when the phone closes again. */
  let ring: GainNode | null = null;
  let opened = -1;
  let landed = -1;

  function apart(x: number, at: number) {
    falling = falling.filter((t) => t > at);
    if (falling.length >= CROWD) return;
    const s = ctx.createBufferSource();
    // Never the same one twice running.
    s.buffer = crumbs[(crumbled += 1 + Math.floor(Math.random() * 10)) % crumbs.length];
    const side = pan(clamp(x) * 1.6 - 0.8, dust);
    const loud = gain(0.12 + 0.1 * Math.random(), side);
    s.connect(loud);
    // Several can come loose in one frame.
    const start = at + LEAD + Math.random() * 0.03;
    s.start(start);
    free(s, [loud, side]);
    falling.push(start + s.buffer.duration);
  }

  /** Writes the breath down from a time on. */
  function write(b: Breath, from: number, end: number) {
    for (const [param, value] of b.moves) {
      param.cancelScheduledValues(from + 0.001);
      for (let t = from + KNOT; t < end; t += KNOT) param.linearRampToValueAtTime(value(b.way(t)), t);
      param.linearRampToValueAtTime(value(b.way(end)), end);
    }
    const inside = Math.max(from, b.start + ATTACK);
    b.hush = Math.max(inside, end - HUSH);
    b.mouth.gain.cancelScheduledValues(inside + 0.001);
    b.mouth.gain.setValueAtTime(1, b.hush);
    b.mouth.gain.linearRampToValueAtTime(0, b.hush + 0.045);
    b.sources.forEach((s) => s.stop(b.hush + 0.06));
  }

  /** Breathes: a new one, or the one there is goes another way from here. */
  function breathe(end: number, at: number, way: (from: number, u: number, v: number) => Way, notes: boolean) {
    const old = breath && at + LEAD < breath.hush ? breath : null;
    if (old) {
      const from = old.start + Math.ceil((at + LEAD - old.start) / KNOT) * KNOT;
      const u = old.way(from);
      old.way = way(from, u, (old.way(from + 0.01) - u) / 0.01);
      if (!notes) old.note = RISE.length;
      return write(old, from, Math.max(end, from + KNOT));
    }
    const start = at + LEAD;
    const mouth = gain(0, breathing);
    mouth.gain.setValueAtTime(0, start);
    mouth.gain.linearRampToValueAtTime(1, start + ATTACK);
    const round = pan(0, mouth);
    const blow = gain(0, round);
    const open = filter("bandpass", 300, 0.8, blow);
    const sing = gain(0, round);
    const strings = SING.map((n) => filter("bandpass", hz(n), 24, sing));
    const under = gain(0, mouth);
    const veil = filter("lowpass", 200, 0.4, under);
    const wind = air(open, start);
    strings.forEach((s) => wind.connect(s));
    const sources: AudioScheduledSourceNode[] = [wind];
    PULL.forEach((n, i) => {
      const o = ctx.createOscillator();
      [o.type, o.frequency.value] = [i ? "triangle" : "sine", hz(n)];
      const level = gain(i ? 1 : 0.5, veil);
      o.connect(level);
      o.start(start);
      free(o, [level]);
      sources.push(o);
    });
    free(sources[0], [mouth, round, blow, open, sing, ...strings, under, veil]);
    const b: Breath = {
      start, hush: 0, way: way(start, 0, 0), mouth, round, sources, note: notes ? 0 : RISE.length, last: -1, seen: start,
      moves: [
        [blow.gain, (u) => 0.55 * 10 ** (1.2 * (u - 1))],
        [sing.gain, (u) => 1.6 * 10 ** (1.5 * (u - 1))],
        [open.frequency, (u) => 300 * 10 ** u],
        [round.pan, (u) => 0.65 * Math.sin(3 * Math.PI * u)],
        [under.gain, (u) => 0.14 * 10 ** (1.7 * (u - 1))],
        [veil.frequency, (u) => 200 * 6 ** u],
      ],
    };
    for (const [param, value] of b.moves) param.setValueAtTime(value(b.way(start)), start);
    breath = b;
    write(b, start, Math.max(end, start + ATTACK + KNOT));
  }

  /** Whatever is in the air makes way. */
  function still(at: number, slow: number) {
    ring?.gain.setTargetAtTime(0, at, slow);
    ring = null;
  }

  function gather(long: number, at: number) {
    still(at, 0.25);
    breathe(at + Math.max(0, long), at, (from, u, v) => glide(from, at + Math.max(0, long), u, v || 1 / Math.max(KNOT, long)), true);
  }

  /** False when it has only just opened. */
  function open(at: number) {
    if (at - opened < 0.3) return false;
    opened = at;
    still(at, 0.05);
    const t = at + LEAD;
    // The breath stops right here, if it hasn't yet.
    if (breath && t < breath.hush) {
      const cut = Math.max(t, breath.start + ATTACK);
      breath.mouth.gain.cancelScheduledValues(cut + 0.001);
      breath.mouth.gain.setValueAtTime(1, cut);
      breath.mouth.gain.linearRampToValueAtTime(0, cut + 0.03);
      breath.sources.forEach((s) => s.stop(cut + 0.05));
    }
    breath = null;
    const all = (ring = gain(1, portal));
    // The hit. Its octaves carry it where a speaker is too small for the F under them.
    tone("sine", hz(41), all, 0.5, t, 0.008, 0.9, hz(29));
    tone("triangle", hz(41), all, 0.26, t, 0.01, 0.8);
    tone("triangle", hz(53), all, 0.2, t, 0.01, 0.8);
    // The portal blooms: the same chord, soft, a little behind it.
    const warm = filter("lowpass", 1500, 0.3, all);
    for (const [note] of CHORD.slice(0, 5)) tone("triangle", hz(note), warm, 0.055, t, 0.22, 2.8);
    const sides = CHORD.map(([note, x], i) => {
      const side = pan(x, all);
      glass(note, side, 0.1, t + i * 0.012, 3.4);
      return side;
    });
    // Air that goes out to both sides and falls.
    for (const x of [-1, 1]) {
      const side = pan(0, all);
      side.pan.setValueAtTime(0, t);
      side.pan.linearRampToValueAtTime(x * 0.9, t + 0.5);
      const loud = gain(0, side);
      loud.gain.setValueAtTime(0, t);
      loud.gain.linearRampToValueAtTime(0.6, t + 0.05);
      loud.gain.setTargetAtTime(0, t + 0.05, 0.4);
      const low = filter("lowpass", 6000, 0.3, loud);
      low.frequency.setValueAtTime(6000, t);
      low.frequency.exponentialRampToValueAtTime(350, t + 1.4);
      const n = air(low, t);
      n.stop(t + 3);
      free(n, [side, loud, low]);
    }
    // The chord rings longest: everything goes with an empty note after it.
    const end = ctx.createConstantSource();
    end.start(t);
    end.stop(t + 6);
    free(end, [all, warm, ...sides]);
    return true;
  }

  function part(n: number, at: number) {
    // Two in one frame are two notes, not one.
    const t = Math.max(at + LEAD, landed + 0.05);
    if (t > at + 0.4) return;
    landed = t;
    glass(PARTS[clamp(Math.round(n), 0, PARTS.length - 1)], portal, 0.05, t, 0.6);
  }

  function back(at: number) {
    still(at, 0.12);
    const long = 0.75;
    breathe(at + long, at, (from, u) => (t) => (u ? u * (1 - clamp((t - from) / long)) ** 1.5 : 0.7 * Math.sin(Math.PI * clamp((t - from) / long) ** 0.45)), false);
  }

  return {
    apart,
    gather,
    open,
    part,
    back,
    /** The notes of the breath, up to `until`. */
    play(until: number) {
      const b = breath;
      if (!b) return;
      for (; b.seen < Math.min(until, b.hush); b.seen += 0.005) {
        const u = b.way(b.seen);
        if (b.note >= RISE.length || u < when(b.note) || b.seen - b.last < 0.05) continue;
        // In a hurry it leaves some out and still climbs.
        while (b.note < RISE.length - 1 && u >= when(b.note + 1)) b.note++;
        glass(RISE[b.note], b.round, 0.03 + 0.04 * u, b.seen, 0.9);
        b.last = b.seen;
        b.note++;
      }
    },
  };
}
