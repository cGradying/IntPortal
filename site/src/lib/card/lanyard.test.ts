import { describe, expect, it } from "vitest";
import { BACK, INK, lanyard, MOVES, SNAP } from "./lanyard";
import wasm from "./lanyard.wasm?url&inline";

// The physics are tested in the crate (`cargo test -p intportal-lanyard`). This is about the file in git: that it is
// built from it, small, and says what the page reads.
const hung = async () => {
  const l = await lanyard();
  l.x.hang(500, -12, 100, 240, 350, 497, 31, 35, 30, 2);
  l.x.wall(1440, 860);
  l.x.advance(0);
  return l;
};
const run = (l: Awaited<ReturnType<typeof hung>>, seconds: number) => {
  let what = 0;
  for (let t = 0; t < seconds; t += 1 / 60) what = l.x.advance(1 / 60);
  return what;
};

describe("077 C12 the lanyard the page loads", () => {
  it("is small, and never asks for more memory", async () => {
    expect(wasm.length).toBeLessThan(48 * 1024);
    const l = await hung();
    const was = l.x.memory.buffer;
    l.x.drop_in();
    run(l, 2);
    expect(l.x.memory.buffer).toBe(was);
    expect(was.byteLength).toBeLessThanOrEqual(128 * 1024);
  });
  it("hangs from two straps, one slice of cloth each", async () => {
    const l = await hung();
    expect(l.x.advance(0) & MOVES).toBe(0);
    expect(l.pose.x).toBeCloseTo(500, 0);
    expect(l.pose.y).toBeGreaterThan(262);
    expect(l.pose.y).toBeLessThan(273);
    const { far, all } = l.slices;
    expect([far, all.length]).toEqual([1, 18]);
    // One leans to the right on its way down, the other to the left.
    expect(all[1]).toBeCloseTo(-0.384, 1);
    expect(all[10]).toBeCloseTo(0.384, 1);
  });
  it("drops in, comes to rest and then asks for nothing", async () => {
    const l = await hung();
    l.x.drop_in();
    expect(run(l, 1) & MOVES).toBe(1);
    expect(run(l, 9) & MOVES).toBe(0);
    expect(l.squares.length).toBe(0);
  });
  it("snaps back from a long pull, and paints the sparks for it", async () => {
    const l = await hung();
    const at = l.pose;
    l.x.grab(at.x, at.y + 200);
    l.x.drag(at.x, at.y + 300);
    run(l, 0.8);
    expect(l.slices.hot[0]).toBeGreaterThan(0.5);
    expect(l.squares.length).toBe(0);
    l.x.let_go();
    let [snap, most] = [0, 0];
    for (let i = 0; i < 60; i++) {
      if (l.x.advance(1 / 60) & SNAP) snap ||= l.snap;
      most = Math.max(most, l.squares.length / 4);
    }
    expect(snap).toBeGreaterThan(0.5);
    expect(most).toBeGreaterThan(200);
  });
  it("shows its back after a tap, and only the ink it has cells for", async () => {
    const l = await hung();
    l.x.flip(1);
    expect(run(l, 4) & BACK).toBe(BACK);
    expect(INK.reduce((a, b) => a + b)).toBe(63);
  });
});
