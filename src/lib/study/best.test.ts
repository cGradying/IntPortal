import { beforeEach, expect, it, vi } from "vitest";

const kept = new Map<string, number>();
vi.mock("../api", () => ({
  api: {
    studyBest: async (deck: string, score: number) => {
      const before = kept.get(deck) ?? 0;
      kept.set(deck, Math.max(before, score));
      return before;
    },
  },
}));
import { bestFor, moveOldBests } from "./best";

beforeEach(() => {
  kept.clear();
  // Stored keys are the object's own, as in a browser; the methods sit on its prototype.
  const storage = Object.create({
    getItem(this: Record<string, string>, k: string) { return this[k] ?? null; },
    setItem(this: Record<string, string>, k: string, v: string) { this[k] = v; },
    removeItem(this: Record<string, string>, k: string) { delete this[k]; },
  });
  Object.assign(globalThis, { localStorage: storage });
});

it("c23: bests saved in the page move to the store once", async () => {
  localStorage.setItem("studyBest:dsa", "120");
  localStorage.setItem("studyBest:all", "junk");
  localStorage.setItem("theme", "ube");
  await moveOldBests();
  expect(Object.keys(localStorage)).toEqual(["theme"]);
  expect(await bestFor("dsa")).toBe(120);
  expect(await bestFor("dsa", 90)).toBe(120);
  expect(await bestFor("dsa", 150)).toBe(120);
  expect(await bestFor("dsa")).toBe(150);
  expect(await bestFor("all")).toBe(0);
});
