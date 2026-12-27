import { expect, it } from "vitest";
import { GPA, needed } from "./grades";

it("077 C11 the example term has the numbers the core test holds", () => {
  expect(GPA).toBe(1.28);
  expect([1.1, 1.25, 1.5, 2].map(needed)).toEqual([0.94, 1.22, 1.69, 2.64]);
});
