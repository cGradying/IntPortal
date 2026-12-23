import { expect, test } from "vitest";
import { once, percent, reviewed } from "./memory";

test("the home page's numbers (077 C5)", () => {
  expect(percent(reviewed(30))).toBe("95%");
  expect(percent(once(30))).toBe("56%");
  // Just before each review it has faded to about 90 %, and the review brings it back.
  expect(reviewed(14)).toBe(1);
  expect(percent(reviewed(13.99))).toBe("90%");
});
