import { describe, expect, it } from "vitest";
import { blend, CHORDS, CLIMB, PLACES, TUNE } from "./theme";

// F major.
const KEY = new Set([5, 7, 9, 10, 0, 2, 4]);
const inKey = (n: number) => KEY.has(n % 12);

describe("077 C21 one sound", () => {
  it("keeps everything anyone can play in one key", () => {
    for (const c of CHORDS) for (const n of [c.bass, ...c.pad, ...c.pluck]) expect(inKey(n), String(n)).toBe(true);
    for (const [, n] of TUNE.flat()) expect(inKey(n)).toBe(true);
    for (const n of CLIMB) expect(inKey(n)).toBe(true);
    expect(CLIMB).toHaveLength(10);
  });
  it("never holds two notes a semitone apart", () => {
    CHORDS.forEach((c, i) => {
      // The long note of the tune, over the pad.
      const held = [...c.pad, ...TUNE[i].filter(([s]) => s === 8).map(([, n]) => n)].sort((a, b) => a - b);
      held.forEach((n, k) => k && expect(n - held[k - 1], `chord ${i}`).not.toBe(1));
    });
  });
  it("keeps the tune inside its two bars, in order", () => {
    for (const bars of TUNE) {
      const at = bars.map(([s]) => s);
      expect([...at].sort((a, b) => a - b)).toEqual(at);
      expect(at.at(-1)).toBeLessThan(32);
    }
  });
  it("is one piece everywhere: the pad never stops, and players come and go by degrees", () => {
    for (const [name, p] of Object.entries(PLACES)) {
      expect(p.pad, name).toBeGreaterThan(0.5);
      for (const v of Object.values(p)) expect(v).toBeLessThanOrEqual(1);
    }
    expect(blend("today", "game", 0)).toMatchObject({ pad: 1, tune: 0.8, drums: 0 });
    expect(blend("today", "game", 0.5).drums).toBe(0.5);
    expect(blend("today", "game", 1)).toMatchObject({ drums: 1, tune: 0 });
  });
});
