import { expect, it } from "vitest";
import { FORMS } from "./forms";
import { FLY, LATE, sculptor } from "./voxels";

const there = (bits: { size: number }[]) => bits.filter((b) => b.size > 0.99).length;

it("C23: the blocks come out of the phone, build the sculpture and go back in", () => {
  const s = sculptor();
  expect(s.gone(0)).toBe(true);
  s.become("bell", 1000, [8, 0, 0]);
  // They all start inside the phone.
  expect(s.at(1000).every((b) => b.size === 0)).toBe(true);
  const built = s.at(1000 + FLY + LATE);
  expect(there(built)).toBe(FORMS.bell.voxels.length);
  const [b, v] = [built[0], FORMS.bell.voxels[0]];
  expect(Math.hypot(b.x - v.x, b.y - v.y, b.z - v.z)).toBeLessThan(0.001);
  expect(b.tone).toBe(v.tone);
  s.become(null, 5000, [8, 0, 0]);
  expect(there(s.at(5000 + FLY + LATE))).toBe(0);
  expect(s.gone(5001 + FLY + LATE)).toBe(true);
});

it("C23: one sculpture turns into the next without a jump, also halfway", () => {
  const s = sculptor();
  s.become("bell", 0, [8, 0, 0]);
  const before = s.at(300);
  s.become("lock", 300, [8, 0, 0]);
  s.at(300).forEach((b, i) => {
    if (before[i].size < 0.01) return;
    expect(Math.hypot(b.x - before[i].x, b.y - before[i].y, b.z - before[i].z)).toBeLessThan(1.5);
  });
  expect(there(s.at(300 + FLY + LATE))).toBe(FORMS.lock.voxels.length);
});

it("C23: with Reduce Motion a sculpture is there at once, and gone at once", () => {
  const s = sculptor();
  s.become("bell", 1000, [8, 0, 0], true);
  expect(there(s.at(1000))).toBe(FORMS.bell.voxels.length);
  s.become(null, 2000, [8, 0, 0], true);
  expect(there(s.at(2000))).toBe(0);
  expect(s.gone(2001)).toBe(true);
});
