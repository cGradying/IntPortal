// @ts-expect-error type error without @types/node package
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { animate, holdsStill } from "./quiet";

describe("nothing draws where nobody is looking (#189)", () => {
  it("a hidden app holds everything still", () => {
    expect(holdsStill({ hidden: true, covered: false, inShell: false })).toBe(true);
    expect(holdsStill({ hidden: true, covered: false, inShell: true })).toBe(true);
  });
  it("LAR's window stills the screens behind it, not LAR himself", () => {
    expect(holdsStill({ hidden: false, covered: true, inShell: true })).toBe(true);
    expect(holdsStill({ hidden: false, covered: true, inShell: false })).toBe(false);
  });
  it("in plain view, things move", () => {
    expect(holdsStill({ hidden: false, covered: false, inShell: true })).toBe(false);
  });
  it("the CSS pauses every animation under the same two attributes", () => {
    const css = readFileSync(new URL("./app.css", import.meta.url), "utf8");
    expect(css).toMatch(/:root\[data-hidden\] \*,[\s\S]*?:root\[data-behind\] \.shell \*[\s\S]*?animation-play-state: paused !important;/);
  });
});

describe("065 C9: still things stay still", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** A page with a 60 Hz screen; `step(n)` runs n frames. */
  function page() {
    let now = 0;
    let queued: ((t: number) => void) | null = null;
    let see: (es: { isIntersecting: boolean }[]) => void = () => {};
    vi.stubGlobal("document", { hidden: false, documentElement: { hasAttribute: () => false }, addEventListener() {}, removeEventListener() {} });
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("removeEventListener", () => {});
    vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => ((queued = f), 1));
    vi.stubGlobal("cancelAnimationFrame", () => (queued = null));
    vi.stubGlobal("IntersectionObserver", class { constructor(f: typeof see) { see = f; } observe() {} disconnect() {} });
    const step = (n: number) => { for (let i = 0; i < n; i++) { now += 1000 / 60; const f = queued; queued = null; f?.(now); } };
    return { step, see: (on: boolean) => see([{ isIntersecting: on }]), asleep: () => queued === null };
  }
  const el = { closest: () => null } as unknown as Element;

  it("draws every frame, or 30 a second when asked", () => {
    const p = page();
    let all = 0, half = 0, slow = 33;
    const stop = animate(() => all++, () => el);
    p.step(60);
    stop();
    animate(() => half++, () => el, () => slow);
    p.step(60);
    expect([all, half]).toEqual([60, 30]);
    slow = 0;
    p.step(60);
    expect(half).toBe(90);
  });
  it("stops asking for frames while scrolled out of view, and picks up again", () => {
    const p = page();
    let n = 0;
    animate(() => n++, () => el);
    p.step(10);
    p.see(false);
    p.step(10);
    expect([n, p.asleep()]).toEqual([10, true]);
    p.see(true);
    p.step(5);
    expect(n).toBe(15);
  });
});
