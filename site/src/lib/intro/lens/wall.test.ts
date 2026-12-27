import { describe, expect, it } from "vitest";
import { seen } from "../types";
import { CHAT } from "../chat";
import { burn } from "../../ramp";
import { column, fly, HOT, LANDED, lay, leaves, lights, SLOTS, TALL, window, type Box } from "./wall";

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
  it("pulls the nearest in first, and all of them before the first chapter", () => {
    const goes = leaves([300, 20, 900, 120]);
    expect(goes.map(([from]) => from).map((v, _, all) => all.filter((o) => o < v).length)).toEqual([2, 0, 3, 1]);
    for (const [from, to] of goes) expect(from > 0.1 && to > from && to <= LANDED + 1e-9).toBe(true);
    expect(LANDED).toBeLessThan(0.9);
  });
  it("takes a question from its place to its part of the app, and leaves nothing there", () => {
    const go: [number, number] = [0.3, 0.5];
    expect(fly(0.3, go, [100, 600], [900, 300])).toBeNull();
    const first = fly(0.301, go, [100, 600], [900, 300])!;
    expect([first.x, first.y].map(Math.round)).toEqual([100, 600]);
    expect(first.scale).toBeCloseTo(1, 2);
    const last = fly(0.9, go, [100, 600], [900, 300])!;
    expect([last.x, last.y].map(Math.round)).toEqual([900, 300]);
    expect(last.scale).toBe(0);
    // It never turns back on its way.
    const xs = Array.from({ length: 21 }, (_, i) => fly(0.301 + i * 0.0099, go, [100, 600], [900, 300])!.x);
    expect(xs.every((x, i) => !i || x >= xs[i - 1])).toBe(true);
  });
  it("lights the screen from where they land, all of it in time, and dark before", () => {
    const [cols, rows] = [40, 90];
    const when = lights(cols, rows, CHAT.map((c, i) => [...c.at, 0.32 + i * 0.01]));
    const at = (x: number, y: number) => when[Math.floor((y / 100) * rows) * cols + Math.floor((x / 100) * cols)];
    expect(at(...CHAT[0].at)).toBeLessThan(at(50, 5));
    expect(Math.max(...when)).toBeLessThan(0.78);
    const dark = new Uint8ClampedArray(cols * rows * 4).fill(255);
    const out = new Uint8ClampedArray(dark.length);
    const strong = () => new Set(out.filter((_, i) => i % 4 === 3));
    burn(out, dark, when, HOT, 0);
    expect([out[0], ...strong()]).toEqual([255, 255]);
    burn(out, dark, when, HOT, 1);
    expect([...strong()]).toEqual([0]);
  });
  it("knows where on the app's screen every question is answered", () => {
    for (const c of CHAT) for (const v of c.at) expect(v > 0 && v < 100).toBe(true);
  });
});
