import { describe, expect, it } from "vitest";
import { FEATURES } from "./features";
import { FAQ } from "./help";
import { QUESTIONS, ROWS } from "./questions";

describe("077 C11 the questions", () => {
  const all = QUESTIONS.flatMap((t) => t.ask);
  it("each one leads to a feature or an answer that exists", () => {
    const features = new Set(FEATURES.map((f) => f.slug));
    const help = new Set(FAQ.map((f) => f.id));
    for (const { q, to } of all) expect("feature" in to ? features.has(to.feature) : help.has(to.help), q).toBe(true);
  });
  it("has something to try in every topic, and never the same thing twice", () => {
    const demos = all.flatMap((x) => x.demo ?? []);
    expect(new Set(demos).size).toBe(demos.length);
    for (const t of QUESTIONS) expect(t.ask.filter((x) => x.demo).length, t.name).toBeGreaterThanOrEqual(2);
  });
  it("has a picture for every answer that is only words", () => {
    for (const x of all) expect(Boolean(x.demo) !== Boolean(x.sprite), x.q).toBe(true);
  });
  it("puts every question in one row, and every topic in every row", () => {
    expect(ROWS.flat().map((b) => b.ask.q).sort()).toEqual(all.map((x) => x.q).sort());
    for (const row of ROWS) expect(new Set(row.map((b) => b.topic)).size).toBe(QUESTIONS.length);
  });
  it("asks each thing once, and answers in at most 170 characters", () => {
    expect(new Set(all.map((x) => x.q)).size).toBe(all.length);
    for (const { q, a } of all) expect(a.length, q).toBeLessThanOrEqual(170);
  });
});
