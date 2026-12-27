// Spec 077 C23: what LAR talks about, built out of small blocks that come out of the phone. One set of blocks:
// from one sculpture to the next they fly over to their new places, and those not needed go back in. Drawn on a
// plain canvas, nearest last. Pure up to `draw`, so the flight is tested.
import { FORMS, MAX } from "./forms";
import { RAMP } from "../ramp";

type P = [x: number, y: number, z: number];
export type Bit = { x: number; y: number; z: number; /** 0 is gone. */ size: number; tone: number };
/** How long one block flies and how long the last one waits for its turn, in ms. */
export const FLY = 620;
export const LATE = 380;

export function sculptor() {
  let from: Bit[] = Array.from({ length: MAX }, () => ({ x: 0, y: 0, z: 0, size: 0, tone: 2 }));
  let to: Bit[] = from;
  let since = -Infinity;
  const ease = (k: number) => 1 - (1 - k) ** 3;

  function at(now: number): Bit[] {
    return from.map((a, i) => {
      const b = to[i];
      const k = ease(Math.min(1, Math.max(0, (now - since - ((i * 37) % MAX) * (LATE / MAX)) / FLY)));
      // Not in a straight line: they swing out on the way and come in from the side.
      const out = Math.sin(Math.PI * k) * (1 + (i % 5) * 0.35);
      const turn = i * 2.4 + k * 3;
      return { x: a.x + (b.x - a.x) * k + Math.cos(turn) * out, y: a.y + (b.y - a.y) * k + Math.sin(turn) * out, z: a.z + (b.z - a.z) * k + Math.sin(turn * 1.3) * out, size: a.size + (b.size - a.size) * k, tone: k < 0.5 ? a.tone : b.tone };
    });
  }
  return {
    at,
    /** Turns into `form`, or into nothing. `door`: where the phone is, in blocks from the middle. `still`: at once. */
    become(form: string | null, now: number, door: P, still = false) {
      from = at(now).map((b) => (b.size < 0.01 ? { ...b, x: door[0], y: door[1], z: door[2], size: 0 } : b));
      const voxels = form ? FORMS[form].voxels : [];
      to = from.map((b, i) => (voxels[i] ? { ...voxels[i], size: 1 } : { x: door[0], y: door[1], z: door[2], size: 0, tone: b.tone }));
      since = still ? now - FLY - LATE : now;
    },
    /** Nothing is there, nor on its way. */
    gone: (now: number) => now - since > FLY + LATE && to.every((b) => !b.size),
  };
}

const mix = (hex: string, to: number, k: number) => `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + to * k)).join()})`;
/** Each tone from the front, from above and from the side. */
const LIT = RAMP.map((c) => [c, mix(c, 255, 0.3), mix(c, 10, 0.42)]);

/** Draws the blocks round (cx, cy), `u` px a block, turned by `yaw` and seen from a little above. */
export function draw(ctx: CanvasRenderingContext2D, bits: Bit[], cx: number, cy: number, u: number, yaw: number, pitch: number) {
  const [c, s, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  const see = (x: number, y: number, z: number) => {
    const [a, b] = [x * c + z * s, z * c - x * s];
    return [a * u, (b * sp - y * cp) * u, b * cp + y * sp];
  };
  // The three edges of a block, on the canvas.
  const [ex, ey, ez] = [see(1, 0, 0), see(0, 1, 0), see(0, 0, 1)];
  const side = s < 0 ? 1 : -1;
  const face = (fill: string, x: number, y: number, a: number[], b: number[], h: number) => {
    ctx.fillStyle = ctx.strokeStyle = fill;
    ctx.beginPath();
    for (const [i, j] of [[-h, -h], [h, -h], [h, h], [-h, h]]) ctx.lineTo(x + a[0] * i + b[0] * j, y + a[1] * i + b[1] * j);
    ctx.closePath();
    ctx.fill();
    // Closes the hair between two blocks.
    ctx.lineWidth = 0.6;
    ctx.stroke();
  };
  for (const { b, at } of bits.filter((b) => b.size > 0.02).map((b) => ({ b, at: see(b.x, b.y, b.z) })).sort((m, n) => m.at[2] - n.at[2])) {
    const h = b.size / 2;
    const [x, y] = [cx + at[0], cy + at[1]];
    const [front, top, edge] = LIT[b.tone];
    face(edge, x + side * ex[0] * h, y + side * ex[1] * h, ey, ez, h);
    face(top, x + ey[0] * h, y + ey[1] * h, ex, ez, h);
    face(front, x + ez[0] * h, y + ez[1] * h, ex, ey, h);
  }
}
