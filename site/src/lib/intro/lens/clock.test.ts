import { describe, expect, it } from "vitest";
import { ENTER, falls, pace, share, T, tick } from "./clock";

const way = { from: 800, to: 1800 };
/** Runs it at 60 frames a second, the page standing at `px`, and says how long it took. */
const run = (ms: number, px: number, until: (ms: number) => boolean) => {
  let n = 0;
  for (; !until(ms) && n < 2000; n++) ms = tick(ms, px, way, 1000 / 60);
  return (n * 1000) / 60;
};

describe("080 C2 the opening's own clock", () => {
  it("waits for the title to be gone, then plays by itself to the end", () => {
    expect(tick(0, 799, way, 16)).toBe(0);
    expect(run(0, 801, (ms) => ms === T.end)).toBeCloseTo(T.end, -2);
  });
  it("hurries when the page is ahead of it, and is never slower than its own pace", () => {
    const own = run(0, 801, (ms) => ms === T.end);
    const pushed = run(0, 1500, (ms) => ms === T.end);
    const far = run(0, 5000, (ms) => ms === T.end);
    expect(pushed).toBeLessThan(own);
    expect(far).toBeLessThan(pushed);
    // Even then there is something to see.
    expect(far).toBeGreaterThan(900);
    for (const ms of [0, 1000, 3000]) for (const px of [800, 1200, 9999]) expect(pace(ms, px, way)).toBeGreaterThanOrEqual(1);
  });
  it("runs backwards, quickly, but not for a trackpad's bounce", () => {
    expect(tick(1000, 790, way, 16)).toBeGreaterThan(1000);
    expect(run(T.end, 300, (ms) => ms === 0)).toBeLessThan(900);
  });
  it("goes from the scroll's share to the clock's without a jump", () => {
    expect(share(0, 800, way)).toBeCloseTo(ENTER, 4);
    expect(share(1, 900, way)).toBeCloseTo(ENTER, 3);
    expect(share(T.end, 900, way)).toBe(1);
    expect(share(0, 5000, way)).toBeLessThan(ENTER);
  });
  it("takes the bubbles nearest to the phone first", () => {
    const at = falls([300, 20, 900, 120]);
    expect([...at].sort((a, b) => a - b).map((v) => at.indexOf(v))).toEqual([1, 3, 0, 2]);
    expect(at[1]).toBe(0);
  });
});
