import { describe, expect, it } from "vitest";
import { CHORD, CROWD, glide, HUSH, PARTS, PULL, RISE, SING, TILES, when } from "./opening";
import { chapter, intro } from "./story";
import { blend, CHORDS, type Cue, theme } from "./theme";

// A browser's audio without the sound: it only writes down what is asked of it.
type Asked = { param: Param; to: number; at: number };
class Param {
  value = 0;
  constructor(private log: Asked[]) {}
  private ask(to: number, at: number) {
    // What a browser throws on.
    if (!Number.isFinite(to) || !Number.isFinite(at) || at < 0) throw new RangeError(`${to} at ${at}`);
    this.log.push({ param: this, to, at });
  }
  setValueAtTime = this.ask;
  linearRampToValueAtTime = this.ask;
  setTargetAtTime = this.ask;
  exponentialRampToValueAtTime(to: number, at: number) {
    if (to <= 0) throw new RangeError(`a ramp to ${to}`);
    this.ask(to, at);
  }
  cancelScheduledValues() {}
}
class Part {
  outs = new Set<unknown>();
  start0 = Infinity;
  stop0 = Infinity;
  over = false;
  heard: (() => void)[] = [];
  onended?: () => void;
  buffer: { duration: number } | null = null;
  loop = false;
  type = "";
  // Every kind of part has every dial: it is only asked for its own.
  gain; frequency; detune; pan; Q; threshold; knee; ratio; attack; release;
  constructor(public kind: string, log: Asked[]) {
    const p = () => new Param(log);
    this.gain = p(); this.frequency = p(); this.detune = p(); this.pan = p(); this.Q = p();
    this.threshold = p(); this.knee = p(); this.ratio = p(); this.attack = p(); this.release = p();
  }
  connect(to: unknown) { this.outs.add(to); return to; }
  disconnect() { this.outs.clear(); }
  addEventListener(_: string, f: () => void) { this.heard.push(f); }
  start(at = 0) {
    if (this.start0 < Infinity) throw new Error("started twice");
    this.start0 = at;
  }
  stop(at = 0) { this.stop0 = at; }
  get end() { return Math.min(this.stop0, this.buffer && !this.loop ? this.start0 + this.buffer.duration : Infinity); }
}
function band() {
  const log: Asked[] = [];
  const parts: Part[] = [];
  const make = (kind: string) => () => (parts.push(new Part(kind, log)), parts.at(-1)!);
  const ctx = {
    sampleRate: 4000, destination: new Part("out", log),
    createGain: make("gain"), createBiquadFilter: make("filter"), createStereoPanner: make("pan"), createConvolver: make("room"), createDynamicsCompressor: make("top"),
    createOscillator: make("tone"), createBufferSource: make("air"), createConstantSource: make("end"),
    createBuffer: (many: number, long: number, rate: number) => { const d = Array.from({ length: many }, () => new Float32Array(long)); return { duration: long / rate, getChannelData: (i: number) => d[i] }; },
  };
  const play = theme(ctx as unknown as BaseAudioContext, ctx.destination as unknown as AudioNode);
  const own = parts.length;
  const heard = () => parts.slice(own).filter((p) => p.start0 < p.end);
  /** Runs it as the page does, 25 times a second, with the cues on the way. */
  function run(cues: [number, Cue][], long: number, mix = blend("rest", "rest", 0)) {
    const due = [...cues].sort((a, b) => a[0] - b[0]);
    for (let t = 0; t < long; t += 0.04) {
      play.set(mix, 0.5, t);
      while (due.length && due[0][0] <= t) play.cue(due.shift()![1], t);
      play.play(t);
      for (const p of parts) if (p.end <= t && !p.over) (p.over = true), p.onended?.(), p.heard.forEach((f) => f());
    }
  }
  return { play, log, parts, own, heard, run };
}
/** Nobody in the band plays, so all that is heard is the opening. */
const NOBODY = { pad: 0, tune: 0, run: 0, bass: 0, drums: 0, keys: 0 };
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
const KEY = new Set([5, 7, 9, 10, 0, 2, 4]);
const gather = (long: number): Cue => ({ is: "gather", long });
const open: Cue = { is: "open" };
const back: Cue = { is: "back" };
const parts = (from: number, gap = 0.09): [number, Cue][] => Array.from({ length: 10 }, (_, n) => [from + n * gap, { is: "part", n }]);

describe("080 C11 what the opening is made of", () => {
  it("keeps every note in the page's key, and climbs", () => {
    for (const n of [...PULL, ...SING, ...RISE, ...CHORD.map(([n]) => n), ...PARTS, ...TILES]) expect(KEY.has(n % 12), String(n)).toBe(true);
    for (const climb of [RISE, PARTS]) expect([...new Set(climb)].sort((a, b) => a - b)).toEqual(climb);
    CHORD.forEach(([n], i) => i && expect(n - CHORD[i - 1][0]).toBeGreaterThan(1));
  });
  it("really plays those: every tone is a note of the key, or what rings over one, and none is too low to hear", () => {
    const b = band();
    b.run([[0.2, gather(1.8)], [2, open], ...parts(2.2)], 4, NOBODY);
    const asked = b.heard().filter((p) => p.kind === "tone").flatMap((p) => [p.frequency.value, ...b.log.filter((a) => a.param === p.frequency).map((a) => a.to)]).filter(Boolean);
    expect(asked.length).toBeGreaterThan(40);
    const inKey = (f: number) => { const n = 69 + 12 * Math.log2(f / 440); return Math.abs(n - Math.round(n)) < 0.03 && KEY.has(Math.round(n) % 12); };
    for (const f of asked) {
      expect([1, 2.002, 5.4].some((over) => inKey(f / over)), `${f} Hz`).toBe(true);
      expect(f).toBeGreaterThan(40);
    }
  });
  it("brings each note of the breath sooner after the last, all before it is held", () => {
    const at = RISE.map((_, i) => when(i));
    const gaps = at.slice(1).map((t, i) => t - at[i]);
    gaps.forEach((g, i) => i && expect(g).toBeLessThan(gaps[i - 1]));
    expect(at[0]).toBeGreaterThan(0);
    expect(at.at(-1)! * 1.85).toBeLessThan(1.85 - HUSH);
  });
});

describe("080 C12 it starts with what is seen", () => {
  it("starts every part at once, not on the next beat", () => {
    for (const cue of [{ is: "apart", at: 0.5 }, gather(1), open, { is: "part", n: 0 }, back] as Cue[]) {
      const b = band();
      b.play.cue(cue, 0.4);
      const first = Math.min(...b.heard().map((p) => p.start0));
      expect(first, cue.is).toBeGreaterThan(0.4);
      expect(first, cue.is).toBeLessThan(0.45);
    }
  });
  it("lets no more than a crowd of bubbles sound at once", () => {
    const b = band();
    const cues = Array.from({ length: 40 }, (_, i): [number, Cue] => [0.1 + (i / 40) * 1.5, { is: "apart", at: i / 40 }]);
    b.run([...cues, ...cues.map(([, c]): [number, Cue] => [3, c])], 5, NOBODY);
    const grains = b.heard();
    for (const g of grains) expect(grains.filter((o) => o.start0 <= g.start0 && o.end > g.start0).length).toBeLessThanOrEqual(CROWD);
    // Spread out as on the page, nearly all of them are heard. All in one frame, a crowd of them.
    expect(grains.filter((g) => g.start0 < 2).length).toBeGreaterThan(30);
    expect(grains.filter((g) => g.start0 > 2)).toHaveLength(CROWD);
  });
  it("hurries to a new end without a corner or a step back", () => {
    const calm = glide(1, 3, 0, 0.5);
    expect(calm(1)).toBe(0);
    expect(calm(2)).toBeCloseTo(0.5);
    const fast = glide(2, 2.5, 0.5, 0.5);
    expect(fast(2)).toBe(0.5);
    expect((fast(2.001) - fast(2)) / 0.001).toBeCloseTo(0.5, 1);
    expect(fast(2.5)).toBeCloseTo(1);
    for (let t = 2; t < 2.6; t += 0.01) expect(fast(t + 0.01)).toBeGreaterThanOrEqual(fast(t));
  });
  it("is over when the portal opens, however early or late that is", () => {
    const last = (cues: [number, Cue][]) => { const b = band(); b.run(cues, 8, NOBODY); return Math.max(...b.heard().filter((p) => p.loop).map((p) => p.stop0)); };
    // By itself, just before the end it was told, the last time it was told.
    expect(last([[0.4, gather(1.8)]])).toBeLessThan(2.25);
    expect(last([[0.4, gather(1.8)], [1, gather(0.5)]])).toBeLessThan(1.6);
    // Cut by the hit: what blows on is the portal's own air, 3 seconds from there.
    const b = band();
    b.run([[0.4, gather(1.8)], [1, open]], 1.2, NOBODY);
    const air = b.heard().filter((p) => p.loop).map((p) => p.stop0);
    expect(air).toHaveLength(3);
    expect(air[0]).toBeLessThan(1.15);
  });
  it("counts parts that land in one frame as a climb, one after the other", () => {
    const b = band();
    b.run(parts(1, 0), 3, NOBODY);
    const at = [...new Set(b.heard().map((p) => p.start0))];
    expect(at.length).toBeGreaterThan(5);
    at.forEach((t, i) => i && expect(t - at[i - 1]).toBeGreaterThan(0.049));
  });
});

describe("080 C11 the band makes way", () => {
  const all = blend("game", "game", 0);
  it("steps back, and always comes back, also when nothing opens", () => {
    for (const cues of [[[0.4, gather(1)]], [[0.4, gather(1)], [1.4, open]], [[1, open]], [[1, back]], [[0.4, gather(1)], [0.8, back]]] as [number, Cue][][]) {
      const b = band();
      b.play.set({ ...all, drums: 0.9 }, 0.5, 0);
      const drums = b.log.find((a) => a.to === 0.9)!.param;
      b.run(cues, 5, { ...all, drums: 0.9 });
      const levels = b.log.filter((a) => a.param === drums).map((a) => a.to);
      expect(Math.min(...levels)).toBeLessThan(0.1);
      expect(levels.at(-1)).toBe(0.9);
    }
  });
  it("comes back in F, wherever the tune was", () => {
    for (const at of [1, 7, 12.25, 13, 19.9]) {
      const b = band();
      const pad = b.parts.filter((p) => p.kind === "tone").map((p) => p.frequency);
      b.run([[at, open]], at + 2, all);
      const last = b.log.filter((a) => pad.includes(a.param)).slice(-10).map((a) => a.to);
      expect(new Set(last), String(at)).toEqual(new Set(CHORDS[0].pad.map(hz)));
    }
  });
});

it("080 leaves nothing behind, whatever comes in whatever order", () => {
  let seed = 1;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 60; round++) {
    const b = band();
    const cues = Array.from({ length: 14 }, (): [number, Cue] => {
      const pick = chance();
      const cue: Cue = pick < 0.3 ? gather(chance() * 2) : pick < 0.5 ? open : pick < 0.7 ? back : pick < 0.85 ? { is: "apart", at: chance() * 3 - 1 } : { is: "part", n: Math.floor(chance() * 14) };
      return [chance() * 3, cue];
    });
    b.run(cues, 11, NOBODY);
    // A source that has ended goes by itself. What it played through has to be let go.
    const left = b.parts.slice(b.own).filter((p) => (p.start0 < Infinity ? !p.over : p.outs.size));
    expect(left.map((p) => p.kind), JSON.stringify(cues)).toEqual([]);
  }
});

describe("080 what the band plays under the opening", () => {
  it("goes from the chat to the first chapter without a jump", () => {
    const mix = (p: number) => { const s = intro(p); return { ...blend(s.from, s.to, s.k), open: s.open }; };
    expect(mix(0)).toEqual({ ...blend("chat", "chat", 0), open: 0 });
    expect(mix(1)).toEqual({ ...blend("today", "today", 0), open: chapter(0, 0, 0).open });
    for (let p = 0; p < 1; p += 0.01) for (const [k, v] of Object.entries(mix(p))) expect(Math.abs(v - mix(p + 0.01)[k as "pad"]), `${k} at ${p}`).toBeLessThan(0.08);
  });
  it("has nobody typing once the chat has come apart", () => {
    const s = intro(0.6);
    expect(blend(s.from, s.to, s.k)).toMatchObject({ keys: 0, tune: 0, drums: 0 });
  });
});
