import { describe, expect, it } from "vitest";
import { order, picture } from "./askGround";

describe("077 C11 the answer's ground", () => {
  it("turns every tile once, the nearest first, and all of them in time to finish", () => {
    const { cols, turn } = order(393, 188, 200, 260);
    expect(turn.length).toBe(cols * 38);
    expect(Math.min(...turn)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...turn)).toBeLessThanOrEqual(0.88);
    // The tile above the press goes well before the far corner.
    expect(turn[37 * cols + 40]).toBeLessThan(turn[0]);
  });
  it("leaves only the stepped corners open, with the screen and the sprite in place", () => {
    const w = 120;
    const h = 200;
    const flat = picture(w, h, "#7ea3e0");
    expect(flat.filter((p) => !p).length).toBe(4 * (5 + 3 + 2 + 1 + 1));
    const dark = picture(w, h, "#7ea3e0", { x: 10, y: 20, w: 100, h: 60 });
    expect(dark[50 * w + 60]).not.toBe(flat[50 * w + 60]);
    expect(dark[10 * w + 60]).toBe(flat[10 * w + 60]);
    const icon = picture(w, h, "#7ea3e0", undefined, Array(12).fill("############"));
    expect(icon.filter((p, i) => p !== flat[i]).length).toBeGreaterThanOrEqual(84 * 84 * 0.99);
  });
});
