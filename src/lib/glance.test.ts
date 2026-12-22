import { describe, expect, it } from "vitest";
import { ago, glanceView, isFresh } from "./glance";

describe("glanceView", () => {
  it("counts down to the next class in the island's few characters", () => {
    expect(glanceView({ kind: "next_today", code: "GEED 10053", when: "in 12m" }, "GEED 10053 · in 12m", false, false, false)).toEqual({
      trip: null,
      tone: "calm",
      line: "GEED 10053 · in 12m",
      short: "12m",
    });
    expect(glanceView({ kind: "next_today", code: "GEED 10053", when: "at 1PM" }, "", false, false, false).short).toBe("1PM");
  });

  it("marks a class in session as live, with its end time", () => {
    const v = glanceView({ kind: "in_session", code: "COMP 20073", until: "9AM" }, "COMP 20073 · until 9AM", false, false, false);
    expect([v.tone, v.short]).toEqual(["live", "9AM"]);
  });

  it("puts the journey ahead of the class", () => {
    const next = { kind: "next_today", code: "X", when: "in 5m" } as const;
    expect(glanceView(next, "X · in 5m", true, false, false)).toEqual({ trip: "drive", tone: "calm", line: "On the way to SIS…", short: "" });
    expect(glanceView(next, "X · in 5m", false, true, false).trip).toBe("arrived");
    expect(glanceView(next, "X · in 5m", false, false, true).trip).toBe("stalled");
  });

  it("flags sync trouble", () => {
    expect(glanceView({ kind: "sync_trouble", message: "Couldn't reach SIS" }, "Couldn't reach SIS · Try again", false, false, true)).toEqual({
      trip: "stalled",
      tone: "trouble",
      line: "Couldn't reach SIS · Try again",
      short: "Retry",
    });
  });
});

describe("ago", () => {
  it("reads the last sync in plain words", () => {
    const now = 1_000_000_000_000;
    expect(ago(null, now)).toBe("never");
    expect(ago(String(now / 1000 - 20), now)).toBe("just now");
    expect(ago(String(now / 1000 - 5 * 60), now)).toBe("5 min ago");
    expect(ago(String(now / 1000 - 3 * 3600), now)).toBe("3 h ago");
  });
});

describe("glanceView idle", () => {
  it("keeps the dock away when there is nothing to count down to", () => {
    expect(glanceView({ kind: "day_done", tomorrow: null }, "No more classes today", false, false, false).idle).toBe(true);
    expect(glanceView(undefined, undefined, false, false, false).idle).toBe(true);
    expect(glanceView({ kind: "next_today", code: "X", when: "in 5m" }, "X · in 5m", false, false, false).idle).toBeUndefined();
    expect(glanceView({ kind: "day_done", tomorrow: null }, "", false, false, true).idle).toBe(false);
  });
});

describe("065 C4: fresh data opens as it is", () => {
  const now = 1_800_000_000_000;
  const ago = (min: number) => String(now / 1000 - min * 60);
  it("29 minutes is fresh, 31 isn't", () => {
    expect([isFresh(ago(0), now), isFresh(ago(29), now), isFresh(ago(31), now)]).toEqual([true, true, false]);
  });
  it("never synced, or a clock set back, isn't", () => {
    expect([isFresh(null, now), isFresh("", now), isFresh(ago(-5), now)]).toEqual([false, false, false]);
  });
});
