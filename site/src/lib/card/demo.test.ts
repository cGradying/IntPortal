import { describe, expect, it } from "vitest";
import { after, BADGES, KINDS, SAMPLES } from "./demo";

describe("077 C12 the sample cards", () => {
  it("has a student for every kind of card, and none of them says a grade", () => {
    expect(SAMPLES.length).toBe(KINDS.length);
    expect(Object.keys(SAMPLES[0])).not.toContain("gpa");
  });
  it("counts a day as the app does", () => {
    // 2,180 XP is level 4, a week in a row is the first streak mark, and level 5 starts at 2,500.
    expect(after(SAMPLES[0], 0)).toMatchObject({ streak: 5, level: 4, badges: 0 });
    expect(after(SAMPLES[0], 1)).toMatchObject({ streak: 6, level: 4, badges: 1 });
    expect(after(SAMPLES[0], 2)).toMatchObject({ streak: 7, level: 5, badges: 3 });
  });
  it("changes something else than the streak within three days, on every card", () => {
    for (const s of SAMPLES) {
      const [a, b] = [after(s, 0), after(s, 3)];
      expect(b.level + b.badges).toBeGreaterThan(a.level + a.badges);
    }
  });
  it("never has more badges than there are, nor a bar past its end", () => {
    for (const s of SAMPLES)
      for (let d = 0; d < 400; d += 7) {
        const v = after(s, d);
        expect(v.badges).toBeLessThanOrEqual(BADGES);
        expect(v.next >= 0 && v.next < 1).toBe(true);
      }
  });
});
