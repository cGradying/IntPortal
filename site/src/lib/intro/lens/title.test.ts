import { expect, test } from "vitest";
import { LEAVES, ROWS } from "./title";

test("the answers leave from the bottom up", () => {
  for (let i = 1; i < ROWS.length; i++) {
    expect(LEAVES[i][0]).toBeLessThan(LEAVES[i - 1][0]);
    expect(LEAVES[i][1]).toBeLessThan(LEAVES[i - 1][1]);
  }
});

test("each answer lands where the app has it: the Schedule tab, the row under Due, the Grades tab", () => {
  expect(ROWS.map((r) => [r.is, r.at])).toEqual([["1PM", [31, 95]], ["Thu", [41, 74.3]], ["1.28", [50, 95]]]);
});
