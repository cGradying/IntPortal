// Spec 077 C19: the group chat as a wall, and the phone as a window onto its answers.
import { seen, type M3, type Pose } from "../types";
import { CHAT } from "../chat";
import { BAYER } from "../../ramp";
import { clamp, smooth } from "../../story";

/** Which question stands at which place: everyone asks, nobody twice in a row. */
const LINES = CHAT.flatMap((c, i) => [c.q, ...c.also].map((q) => ({ q, ask: i })));
export const MANY = 170;
export const SLOTS = Array.from({ length: MANY }, (_, i) => LINES[(i * 16) % LINES.length]);

export const TALL = 62;
const GAP = 20;

/** How wide a column of the wall is, and the room beside it. The glass, `glass` px wide, shows a whole one. */
export const column = (glass: number, wide: boolean): [number, number] => (wide ? [Math.min(286, glass - 6), GAP + 6] : [glass - 8, 12]);

export type Slot = { x: number; y: number; w: number };
/** x, y, width, height in px. */
export type Box = [x: number, y: number, w: number, h: number];

/** The wall in stage px, before it moves: columns of bubbles from above the stage down to `floor`, none in a
 *  `clear` box. `lens`: the middle of the glass at rest, and the columns nearest to it come first: slots past
 *  the last place are left out. `widths` is how wide each slot's bubble has to be. `whole`: none is cut off by
 *  the side of a small screen. */
export function lay(W: number, floor: number, widths: number[], clear: Box[], lens: number, [across, gap]: [number, number], whole = false): Slot[] {
  // One column is behind the middle of the glass while the phone is at rest.
  const before = Math.floor((lens + across / 2 - 1) / (across + gap));
  const left = lens - across / 2 - before * (across + gap);
  const cols = Math.ceil((W - left) / (across + gap));
  const out: Slot[] = [];
  for (const c of Array.from({ length: cols }, (_, i) => i).sort((a, b) => Math.abs(a - before) - Math.abs(b - before)))
    for (let y = -40 - ((c * 47) % 80), row = 0; y + TALL < floor && out.length < widths.length; y += TALL + GAP + ((c + row) % 3 ? 0 : 14), row++) {
      const w = Math.min(widths[out.length], across);
      // Mostly theirs, on the left; now and then your own, on the right.
      const mine = (c * 2 + row) % 4 === 1;
      const side = left + c * (across + gap);
      // The other side of its column, where only that one is free.
      const x = [mine ? across - w : 0, mine ? 0 : across - w].map((d) => side + d).find((x) => !clear.some(([cx, cy, cw, ch]) => x < cx + cw && x + w > cx && y < cy + ch && y + TALL > cy));
      if (x === undefined || (whole && (x < 6 || x + w > W - 2))) continue;
      out.push({ x, y, w });
    }
  return out;
}

const times = (a: M3, b: M3) => Array.from({ length: 9 }, (_, i) => [0, 1, 2].reduce((n, k) => n + a[(i - (i % 3)) + k] * b[k * 3 + (i % 3)], 0)) as M3;
const move = (x: number, y: number): M3 => [1, 0, x, 0, 1, y, 0, 0, 1];
function back([a, b, c, d, e, f, g, h, i]: M3): M3 {
  const n = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d].map((v) => v / n) as M3;
}

/** Where the sheet behind the glass has to be, in the glass's own px, so that it stands still on the stage while
 *  the phone moves and turns over it. `own`: 0 as a window, 1 as the phone's own screen. `up`: how far the sheet has gone up. */
export function window(p: Pose, own: number, up: number, d: number, [W, H]: [number, number], [w, h]: [number, number]): M3 {
  const through = back(seen(p, d));
  const flat = back([1, 0, p.x, 0, 1, p.y, 0, 0, 1]);
  const m = through.map((v, i) => v / through[8] + (flat[i] - v / through[8]) * own) as M3;
  return times(times(move(w / 2, h / 2), m), move(-W / 2, -H / 2 - up));
}

export const css = (m: M3) => `matrix3d(${[m[0], m[3], 0, m[6], m[1], m[4], 0, m[7], 0, 0, 1, 0, m[2], m[5], 0, m[8]].map((v) => +v.toFixed(8)).join()})`;

/** When the phone starts to pull the chat in, how long until the last question sets off, and how long the furthest one
 *  is on its way, in shares of the first screen's scroll. */
const [PULL, REACH, WAY] = [0.17, 0.44, 0.19];
/** By here the last one has landed. */
export const LANDED = PULL + REACH + WAY;

/** When each question sets off and lands. `far` is how far each of them is from the phone: the nearest leave first and
 *  one at a time, so they can be read on their way, the rest in a stream behind them. */
export function leaves(far: number[]): [from: number, to: number][] {
  const most = Math.max(1, ...far);
  const out: [number, number][] = [];
  far.map((d, i) => [d, i]).sort((a, b) => a[0] - b[0]).forEach(([d, i], rank) => {
    const from = PULL + REACH * Math.sqrt(rank / Math.max(1, far.length - 1));
    out[i] = [from, from + WAY * (0.6 + 0.4 * (d / most))];
  });
  return out;
}

export type Fly = { x: number; y: number; turn: number; scale: number };
/** Where something is at `p` that goes from `a` to `b`, both its middle. Slow to let go, then faster and faster, on a
 *  bend to one side like water going down, `side` of the way wide. It is small as it lands, and gone. Null while it hasn't left. */
export function fly(p: number, [from, to]: [number, number], [ax, ay]: [number, number], [bx, by]: [number, number], side = 0.18): Fly | null {
  const k = clamp((p - from) / (to - from));
  if (!k) return null;
  const e = k * k * (1.7 - 0.7 * k);
  const bend = Math.sin(Math.PI * e) * side;
  const [dx, dy] = [bx - ax, by - ay];
  return { x: ax + dx * e + dy * bend, y: ay + dy * e - dx * bend, turn: Math.sin(Math.PI * k) * (dx < 0 ? -7 : 7), scale: (1 - 0.74 * e) * (1 - smooth(0.84, 1, k)) };
}

/** How long a cell of it burns before it is the screen. */
export const HOT = 0.034;
/** When each cell of the phone's own screen lights up: from every place where something lands, outwards. `lands`: a
 *  place in % of the screen, and when the first one lands there. */
export function lights(cols: number, rows: number, lands: [x: number, y: number, at: number][]) {
  const out = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const [x, y] = [(i + 0.5) / cols, (j + 0.5) / rows];
      // The screen is about twice as tall as it is wide.
      const first = Math.min(...lands.map(([lx, ly, at]) => at + 0.44 * Math.hypot((x - lx / 100) * 0.45, y - ly / 100)));
      out[j * cols + i] = first + HOT * (BAYER[(j % 4) * 4 + (i % 4)] / 16);
    }
  return out;
}
