// @ts-expect-error no @types/node here, as in the app
import { readFileSync } from "node:fs";
// @ts-expect-error the same
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { hang } from "./phone/hands";
import { SCREENS } from "./phone/screens";
import { cast, off, reveal } from "./story/view";
import { answers, at, CHAPTERS, disc, lamp, OWN, played, RUN, SENT, waves } from "./story";

describe("077 C10 the story", () => {
  it("rests on a chapter, moves to the next, and ends on the last", () => {
    expect(at(0)).toEqual({ from: 0, t: 0 });
    expect(at(0.5)).toEqual({ from: 0, t: 0 });
    expect(at(0.85).t).toBeCloseTo(0.5);
    expect(at(1)).toEqual({ from: 1, t: 0 });
    expect(at(99)).toEqual({ from: CHAPTERS.length - 1, t: 0 });
    expect(at(-1)).toEqual({ from: 0, t: 0 });
  });
  it("plays a chapter's scene from its arrival until the next one starts", () => {
    expect([0.7, 1, 1.7, 3].map((q) => +played(q, 1).toFixed(2))).toEqual([0, 0.3, 1, 1]);
    expect(at(0.7).t).toBe(0);
  });
  it("shows screens that are recorded", () => {
    for (const c of CHAPTERS) expect(SCREENS[c.screen].map((p) => p.id), c.id).toEqual(expect.arrayContaining(["ground", "status", "tabs", "now"]));
  });
});

describe("077 C17 the stage inverts with the bonus", () => {
  it("scores ten right answers the way the app does", () => {
    expect(RUN).toHaveLength(11);
    expect([RUN[0], RUN[1], RUN[10]].map((r) => r.score)).toEqual([0, 10, 240]);
    expect([answers(0), answers(1)]).toEqual([0, 10]);
  });

  it("sends one wave per step of the bonus, and one more to put the colours back", () => {
    const full = (s: number, leaving = 0) => waves(s, leaving).filter((r) => r === 1).length;
    expect(waves(0.3, 0)).toEqual([]);
    expect([full(0.69), full(0.82), full(1)]).toEqual([1, 2, 3]);
    // Back to normal while the next chapter's colour is still on its way.
    expect(full(1, 0.55)).toBe(4);
  });

  it("starts each wave as its answer lands", () => {
    for (const [i, streak] of [3, 6, 10].entries()) {
      const s = Array.from({ length: 1001 }, (_, k) => k / 1000).find((k) => Math.round(answers(k)) >= streak)!;
      expect(waves(s - 0.004, 0).length).toBe(i);
      expect(waves(s + 0.004, 0).length).toBe(i + 1);
    }
  });

  it("draws a disc on the page's dots, and the whole stage once it is past the corner", () => {
    expect(disc(100, 100, 5, 500, 300, 200)).toBe("");
    expect(disc(100, 100, 500, 500, 300, 200)).toBe("M0 0H300V200H0Z");
    const d = disc(150, 150, 60, 500, 300, 300);
    for (const n of d.match(/-?\d+/g)!) expect(+n % 15).toBe(0);
    expect(d).toMatch(/^M150 90H.*Z$/);
  });

  it("keeps the words readable, inverted too", () => {
    const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    const light = (c: number[]) => c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = (a: number[], b: number[]) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
    // What invert(1) hue-rotate(180deg) makes of a colour.
    const inverted = (c: number[]) => {
      const [r, g, b] = c.map((v) => 1 - v);
      const sum = 2 * (0.213 * r + 0.715 * g + 0.072 * b);
      return [r, g, b].map((v) => Math.min(1, Math.max(0, sum - v)));
    };
    const ink = rgb("#1d0f21");
    // The two tones the ground has under the words (story/ground.ts).
    for (const c of CHAPTERS.slice(1))
      for (const tone of c.tones.slice(OWN, OWN + 2)) {
        expect(contrast(ink, rgb(tone)), c.id).toBeGreaterThan(4.5);
        if (c.id === "game") expect(contrast(inverted(ink), inverted(rgb(tone)))).toBeGreaterThan(4.5);
      }
  });

  it("lights the stage from the phone's screen, without a jump", () => {
    for (const [i, c] of CHAPTERS.entries()) {
      expect(c.tones[OWN], c.id).toBe(c.colour ?? "#0b0710");
      expect(lamp(i, 0)[2], c.id).toBe(0);
      for (let s = 0; s < 1; s += 0.001) {
        const [a, b] = [lamp(i, s), lamp(i, s + 0.001)];
        a.forEach((v, k) => expect(Math.abs(v - b[k]), `${c.id} at ${s.toFixed(3)}`).toBeLessThan(0.1));
        expect(Math.abs(b[0]) <= 1 && Math.abs(b[1]) <= 1 && b[2] >= 0 && b[2] < 1.5, c.id).toBe(true);
      }
    }
  });


  // It once hid the ride's own .art, and with it the whole road.
  it("keeps the pieces' styles inside the story", () => {
    const rules = readFileSync("src/lib/story/pieces.css", "utf8").replace(/\/\*[^]*?\*\//g, "").match(/[^{}]+(?=\{)/g)!.map((r: string) => r.trim()) as string[];
    expect(rules.length).toBeGreaterThan(3);
    for (const part of rules.filter((r) => !r.startsWith("@")).flatMap((r) => r.split(/,(?![^(]*\))/))) expect(part.trim()).toMatch(/^(:where\()?\.story /);
  });
});

describe("080 C7, C8 the app's own screens", () => {
  it("weighs less than a picture each", () => {
    const all = ["json", "css"].map((end) => readFileSync(`src/lib/phone/screens.gen.${end}`)).map((f) => gzipSync(f).length);
    expect(all[0] + all[1]).toBeLessThan(25 * 1024);
  });

  const sight = { top: 42, bottom: 735, floor: 743, left: 100, right: 100, mid: 400, deep: 1600, lean: 14, tip: 0, aside: 0 };
  it("scrolls no more than it has to, and to the first piece that fits", () => {
    expect(reveal(0, [[132, 692]], sight)).toBe(0);
    expect(reveal(0, [[474, 835]], sight)).toBe(100);
    expect(reveal(0, [[132, 692], [450, 692]], { ...sight, bottom: 342 })).toBe(350);
    // Too tall for any window: its start.
    expect(reveal(0, [[132, 992]], sight)).toBe(90);
  });

  it("holds a part where it is as it comes nearer", () => {
    for (const tip of [0, 5]) {
      const at = 200;
      const z = off(0.1, sight);
      const [, y] = cast({ x: 0, y: 0, rx: tip, ry: 0 }, sight.deep, 0, at + hang(at, 0.1, { ...sight, tip }) - sight.mid, z);
      expect(y + sight.mid).toBeCloseTo(at, tip ? -1 : 6);
    }
    expect(cast({ x: 300, y: 0, rx: 0, ry: 0 }, 1400, 50, 20, 0)).toEqual([50, 20]);
  });
});
