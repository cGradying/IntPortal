import { describe, expect, it } from "vitest";
import { seen } from "../types";
import { CHAT } from "../chat";
import { column, lay, SLOTS, TALL, window, type Box } from "./wall";

const on = (m: number[], x: number, y: number) => {
  const w = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
};

describe("077 C19 look through it", () => {
  const pose = { x: 300, y: -20, rx: 6, ry: -14, rz: 3, scale: 0.86 };

  it("shows each answer exactly where its question is, however the phone is turned", () => {
    const [W, H, w, h] = [1440, 860, 330, 750];
    const sheet = window(pose, 0, 240, 1400, [W, H], [w, h]);
    for (const [x, y] of [[1010, 660], [940, 900], [1100, 500]]) {
      const [gx, gy] = on(sheet, x, y);
      const [sx, sy] = on(seen(pose, 1400), gx - w / 2, gy - h / 2);
      expect([sx + W / 2, sy + H / 2 + 240].map(Math.round)).toEqual([x, y]);
    }
  });
  it("ends as the phone's own screen", () => {
    const end = { x: 90, y: 30, rx: 5, ry: 8, rz: 0, scale: 1 };
    const [x, y] = on(window(end, 1, 1300, 1400, [1440, 860], [330, 750]), 1440 / 2 + 90 - 165, 1300 + 430 + 30 - 375);
    expect([x, y].map((v) => Math.abs(Math.round(v)))).toEqual([0, 0]);
  });
  it("keeps the wall off the words and off LAR, and no bubble on another", () => {
    const clear: Box[] = [[130, 90, 520, 380], [780, 640, 142, 150]];
    for (const [W, wide] of [[1440, true], [390, false]] as const) {
      const all = lay(W, 1700, SLOTS.map((s) => 90 + s.q.length * 10), clear, wide ? 1080 : 280, column(wide ? 292 : 178, wide));
      expect(all.length).toBeGreaterThan(20);
      for (const [i, a] of all.entries()) {
        for (const [x, y, w, h] of clear) expect(a.x < x + w && a.x + a.w > x && a.y < y + h && a.y + TALL > y).toBe(false);
        for (const b of all.slice(i + 1)) if (Math.abs(a.x - b.x) < 2) expect(Math.abs(a.y - b.y)).toBeGreaterThan(TALL);
      }
    }
  });
  it("knows where on the app's screen every question is answered", () => {
    for (const c of CHAT) for (const v of c.at) expect(v > 0 && v < 100).toBe(true);
  });
});
