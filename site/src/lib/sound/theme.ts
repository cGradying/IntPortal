// Spec 077 C21: the page has one sound. One key, one tempo, one small band and one tune, eight bars that go round.
// Scrolling never starts another piece: it brings players in and lets them go. What the visitor does plays in the
// same tune, on its next beat and in its chord. All of it is made in the browser. It plays into any audio context,
// so it can be rendered to a file and measured. `sound.svelte.ts` turns it on and off.

import { opening } from "./opening";

export const BPM = 78;
/** A sixteenth, in seconds. */
export const STEP = 60 / BPM / 4;
/** Two bars a chord. */
const HALF = 32;
/** The chords as MIDI notes: the bass, the pad, and what is plucked over them, low to high. */
export const CHORDS = [
  { bass: 41, pad: [53, 57, 60, 64, 67], pluck: [65, 69, 72, 76, 77, 81] },
  { bass: 45, pad: [52, 57, 60, 64, 67], pluck: [64, 67, 69, 72, 76, 79] },
  { bass: 38, pad: [53, 57, 60, 62, 69], pluck: [62, 65, 69, 72, 74, 77] },
  { bass: 46, pad: [53, 58, 62, 65, 69], pluck: [62, 65, 70, 74, 77, 82] },
];
/** The tune: at which sixteenth of its two bars, and which note. The first four notes are the page's own sign. */
export const TUNE: [number, number][][] = [
  [[0, 72], [4, 77], [6, 79], [8, 81], [22, 79], [24, 77]],
  [[0, 79], [4, 76], [6, 74], [8, 72], [24, 74]],
  [[0, 69], [4, 74], [6, 77], [8, 81], [22, 79], [24, 77]],
  [[0, 79], [4, 77], [6, 74], [8, 72], [26, 70]],
];
/** Ten right answers climb this, one step each. */
export const CLIMB = [60, 62, 65, 67, 69, 72, 74, 77, 79, 81];

export type Player = "pad" | "tune" | "run" | "bass" | "drums" | "keys";
/** Who plays where on the page, 0 to 1. */
export const PLACES: Record<string, Partial<Record<Player, number>>> = {
  chat: { pad: 0.7, keys: 0.5 },
  /** The phone opens: the band holds its breath, the opening has its own sound. */
  opening: { pad: 0.9, run: 0.15 },
  today: { pad: 1, tune: 0.8, bass: 0.3 },
  free: { pad: 1, run: 0.8 },
  paste: { pad: 0.8, tune: 0.3, bass: 0.8, keys: 1 },
  game: { pad: 0.6, run: 0.5, bass: 1, drums: 1 },
  grade: { pad: 1, tune: 1, run: 0.4, bass: 0.9, drums: 0.5 },
  rest: { pad: 0.8, run: 0.15 },
  ask: { pad: 0.7, run: 0.25, bass: 0.4 },
  /** The card on its lanyard, and the downloads. */
  card: { pad: 0.8, tune: 0.4, run: 0.5, bass: 0.8 },
  home: { pad: 1, tune: 0.9 },
};
export type Mix = Record<Player, number>;
/** What plays between two places, `k` of the way from one to the other. */
export function blend(a: string, b: string, k: number): Mix {
  const at = (p: Player) => (PLACES[a][p] ?? 0) * (1 - k) + (PLACES[b][p] ?? 0) * k;
  return { pad: at("pad"), tune: at("tune"), run: at("run"), bass: at("bass"), drums: at("drums"), keys: at("keys") };
}

export type Cue =
  /** The page's own sign: the sound is on, or he is home. */
  | { is: "sign" }
  /** Something is answered or picked: a note of the chord, `at` 0 (low) to 1. */
  | { is: "note"; at: number; loud?: number }
  /** The `n`th right answer in a row. */
  | { is: "climb"; n: number }
  /** LAR says something: a few quick notes, more for a longer line. */
  | { is: "lar"; long: number }
  /** Blocks fly together. */
  | { is: "build" }
  // The phone opens (spec 080). These start at once, with what is seen, and the band makes way for them.
  /** One bubble comes apart, `at` 0 (left) to 1 (right). */
  | { is: "apart"; at: number }
  /** All of it is drawn in: `long` seconds until the portal opens. Sent again, it hurries to the new end. */
  | { is: "gather"; long: number }
  /** The portal opens. */
  | { is: "open" }
  /** The `n`th part of the app lands, from 0. */
  | { is: "part"; n: number }
  /** It runs backwards. */
  | { is: "back" };

const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);

export function theme(ctx: BaseAudioContext, out: AudioNode) {
  const gain = (v: number, next: AudioNode) => {
    const g = ctx.createGain();
    g.gain.value = v;
    g.connect(next);
    return g;
  };
  const filter = (type: BiquadFilterType, f: number, q: number, next: AudioNode) => {
    const b = ctx.createBiquadFilter();
    [b.type, b.frequency.value, b.Q.value] = [type, f, q];
    b.connect(next);
    return b;
  };
  // Nothing ever jumps out: a soft ceiling over everything.
  const top = ctx.createDynamicsCompressor();
  [top.threshold.value, top.knee.value, top.ratio.value, top.attack.value, top.release.value] = [-20, 14, 5, 0.006, 0.22];
  // Quiet enough to read by.
  top.connect(gain(0.62, out));
  // One room for everyone.
  const room = ctx.createConvolver();
  const air = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 2.2), ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = air.getChannelData(c);
    for (let i = 0, low = 0; i < d.length; i++) {
      low += (Math.random() * 2 - 1 - low) * 0.32;
      d[i] = low * Math.exp((-4.6 * i) / d.length);
    }
  }
  room.buffer = air;
  room.connect(gain(0.5, top));
  const wet = gain(1, room);

  const NAMES: Player[] = ["pad", "tune", "run", "bass", "drums", "keys"];
  const players = Object.fromEntries(NAMES.map((n) => [n, gain(0, top)])) as Record<Player, GainNode>;
  for (const [n, v] of [["pad", 0.35], ["tune", 0.8], ["run", 0.7], ["keys", 0.3], ["drums", 0.12]] as const) players[n].connect(gain(v, wet));
  const touch = gain(1, top);
  touch.connect(gain(0.7, wet));

  // The pad: two voices, so one chord can fade into the next. It opens up as the page does.
  const veil = filter("lowpass", 620, 0.3, players.pad);
  const breath = ctx.createOscillator();
  breath.frequency.value = 0.07;
  const sway = gain(150, ctx.destination);
  sway.disconnect();
  sway.connect(veil.frequency);
  breath.connect(sway);
  breath.start();
  const voices = [0, 1].map(() => {
    const fade = gain(0, veil);
    const notes = [0.022, 0.028, 0.025, 0.022, 0.015].map((loud) =>
      [-4, 5].map((cents) => {
        const o = ctx.createOscillator();
        [o.type, o.detune.value] = ["triangle", cents];
        o.connect(gain(loud, fade));
        o.start();
        return o;
      }),
    );
    return { fade, notes };
  });

  const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  hiss.getChannelData(0).forEach((_, i, d) => (d[i] = Math.random() * 2 - 1));

  /** One short sound: up in `rise` seconds, then away in about `fall`. */
  function ping(source: OscillatorNode | AudioBufferSourceNode, next: AudioNode, loud: number, at: number, rise: number, fall: number) {
    const g = gain(0, next);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + rise);
    g.gain.setTargetAtTime(0, at + rise, fall / 5);
    source.connect(g);
    source.start(at);
    source.stop(at + rise + fall * 1.6);
    source.onended = () => g.disconnect();
  }
  const tone = (type: OscillatorType, f: number, next: AudioNode, loud: number, at: number, rise: number, fall: number, to = f) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    if (to !== f) o.frequency.exponentialRampToValueAtTime(to, at + 0.09);
    ping(o, next, loud, at, rise, fall);
  };
  /** The band's one bell, a soft mallet on glass. The tune, the run and every answer are played on it. */
  function glass(note: number, next: AudioNode, loud: number, at: number, fall = 1.5) {
    tone("sine", hz(note), next, loud, at, 0.004, fall);
    tone("sine", hz(note) * 2.002, next, loud * 0.28, at, 0.003, fall * 0.6);
    tone("sine", hz(note) * 5.4, next, loud * 0.09, at, 0.002, 0.09);
  }
  const noise = (next: AudioNode, loud: number, at: number, fall: number) => {
    const n = ctx.createBufferSource();
    [n.buffer, n.loop] = [hiss, true];
    ping(n, next, loud, at, 0.002, fall);
  };
  const shake = filter("bandpass", 6200, 0.9, players.drums);
  const rim = filter("bandpass", 1750, 2.2, players.drums);
  const click = filter("bandpass", 2300, 1.4, players.keys);
  const voice = filter("lowpass", 1700, 0.5, touch);

  let mix = blend("chat", "chat", 0);
  let step = 0;
  let next = 0;
  let waits: Cue[] = [];
  let lastNote = -1;
  const phone = opening(ctx, { gain, filter, tone, glass, hz, hiss, dry: top, wet });
  /** Until when the band makes way for the opening, 0 for not at all. */
  let away = 0;
  const levels = (at: number, slow: number) => NAMES.forEach((n) => players[n].gain.setTargetAtTime(mix[n] * (!away ? 1 : n === "pad" ? 0.4 : 0.05), at, slow));
  function makeWay(until: number, at: number, slow: number) {
    away = until;
    levels(at, slow);
  }
  /** The chord that sounds now, and which of the two voices has it. */
  let sounding = -1;
  let which = 1;
  /** Which chord sounds at a step. */
  const chord = (n: number) => CHORDS[Math.floor(n / HALF) % CHORDS.length];

  /** Everything the band plays on one sixteenth. */
  function beat(n: number, at: number) {
    const now = chord(n);
    const turn = Math.floor(n / HALF) % CHORDS.length;
    const k = n % HALF;
    const bar = n % 16;
    // A little late on every other one: it leans back.
    const lazy = at + (n % 2 ? STEP * 0.12 : 0);
    if (turn !== sounding) {
      [sounding, which] = [turn, 1 - which];
      now.pad.forEach((note, i) => voices[which].notes[i].forEach((o) => o.frequency.setValueAtTime(hz(note), at)));
      voices[which].fade.gain.setTargetAtTime(1, at, 0.5);
      voices[1 - which].fade.gain.setTargetAtTime(0, at, 0.6);
    }
    if (mix.tune > 0.02) for (const [s, note] of TUNE[turn]) if (s === k) glass(note, players.tune, 0.1, lazy, 2);
    if (mix.run > 0.02 && n % 2 === 0) glass(now.pluck[[0, 2, 4, 1, 3, 5, 2, 4, 0, 3, 1, 4, 2, 5, 3, 1][(n / 2) % 16]], players.run, bar % 8 ? 0.035 : 0.05, lazy, 0.9);
    if (mix.bass > 0.02 && [0, 6, 10].includes(bar)) {
      const f = hz(now.bass - (now.bass > 44 ? 12 : 0) + (bar === 10 ? 7 : 0));
      tone("sine", f, players.bass, bar ? 0.13 : 0.2, lazy, 0.012, bar ? 0.5 : 0.9);
      tone("triangle", f * 2, players.bass, 0.03, lazy, 0.01, 0.4);
    }
    if (mix.drums > 0.02) {
      if (bar === 0 || bar === 7 || bar === 10) tone("sine", 118, players.drums, bar ? 0.18 : 0.26, lazy, 0.003, 0.3, 46);
      if (bar === 4 || bar === 12) noise(rim, 0.16, lazy, 0.09);
      if (n % 2 === 0) noise(shake, bar % 4 ? 0.035 : 0.05, lazy, 0.05);
    }
    // Someone is typing, but in time.
    if (mix.keys > 0.02 && (n * 5) % 8 > 3 && bar < 11) {
      noise(click, 0.09 + 0.05 * Math.random(), lazy, 0.03);
      tone("sine", hz(now.pluck[n % 3] - 12), players.keys, 0.02, lazy, 0.003, 0.08);
    }
  }

  /** The phone's opening. False for a cue that isn't part of it. */
  function opens(cue: Cue, at: number) {
    if (cue.is === "apart") phone.apart(cue.at, at);
    else if (cue.is === "part") phone.part(cue.n, at);
    else if (cue.is === "gather") {
      phone.gather(cue.long, at);
      // It comes back by itself, should nothing open after all.
      makeWay(at + cue.long + 0.5, at, 0.05 + 0.2 * Math.min(1.5, cue.long));
    } else if (cue.is === "open") {
      if (!phone.open(at)) return true;
      makeWay(at + 0.5, at, 0.05);
      // The hit is the first beat of the tune: the band comes back in on it, in F.
      step = Math.max(0, Math.ceil((next - at) / STEP));
      next = at + step * STEP;
    } else if (cue.is === "back") {
      phone.back(at);
      makeWay(at + 0.15, at, 0.15);
    } else return false;
    return true;
  }

  function perform(cue: Cue, at: number) {
    const { pluck } = chord(step);
    if (cue.is === "sign") TUNE[0].slice(0, 4).forEach(([s, note]) => glass(note, touch, 0.13, at + s * STEP * 0.5, 2.6));
    else if (cue.is === "note") glass(pluck[Math.min(5, Math.max(0, Math.round(cue.at * 5)))], touch, 0.075 * (cue.loud ?? 1), at, 1.3);
    else if (cue.is === "climb") {
      glass(CLIMB[Math.min(CLIMB.length, cue.n) - 1] + 12, touch, 0.085, at, 1.2);
      if (cue.n === 3 || cue.n === 6 || cue.n === 10) glass(CLIMB[cue.n - 1] + 24, touch, 0.03, at + STEP, 1.6);
    } else if (cue.is === "lar") {
      const many = Math.min(9, 2 + Math.round(cue.long / 7));
      for (let i = 0; i < many; i++) {
        const f = hz(pluck[(i * 3 + many) % 5] + 12);
        tone("square", f, voice, 0.03, at + i * 0.074, 0.004, 0.07, f * 1.04);
      }
    } else pluck.forEach((note, i) => glass(note + 12, touch, 0.022 + i * 0.004, at + i * 0.055, 0.7));
  }

  return {
    /** Who plays, and how open the sound is, 0 (far away) to 1. */
    set(to: Mix, open: number, at: number) {
      mix = to;
      levels(at, away ? 0.18 : 0.7);
      veil.frequency.setTargetAtTime(520 + 1100 * open, at, 0.9);
    },
    /** Plays on the next beat, but for the phone's opening. Many notes at once are one. */
    cue(cue: Cue, at: number) {
      if (opens(cue, at)) return;
      if (cue.is === "note") {
        if (at - lastNote < STEP * 0.9) return;
        lastNote = at;
      }
      if (waits.length < 6) waits.push(cue);
    },
    /** Call it often: it writes down everything up to `ahead` seconds from now. */
    play(now: number, ahead = 0.16) {
      // Back after a rest: the band goes on from there, it doesn't catch up.
      if (next < now) next = now + 0.05;
      phone.play(now + ahead);
      while (next < now + ahead) {
        if (away && next >= away && step % 4 === 0) makeWay(0, next, 0.45);
        beat(step, next);
        const due = waits;
        waits = [];
        for (const c of due) perform(c, next);
        step++;
        next += STEP;
      }
    },
  };
}
