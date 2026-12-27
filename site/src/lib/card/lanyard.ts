// Spec 077 C12: the page's side of the lanyard. The physics are in Rust (crates/intportal-lanyard, built by
// scripts/lanyard.sh); this loads them, gives them the card's size, and paints the straps. It loads only when the
// visitor gets near the card.
import wasm from "./lanyard.wasm?url&inline";

interface Exports {
  memory: WebAssembly.Memory;
  out(): number;
  ink(): number;
  squares(): number;
  hang(x: number, y: number, spread: number, down: number, cardW: number, cardH: number, hole: number, hook: number, wide: number, scale: number): number;
  wall(w: number, h: number): void;
  still(): void;
  drop_in(): void;
  grab(x: number, y: number): void;
  drag(x: number, y: number): void;
  let_go(): void;
  flip(way: number): void;
  push(x: number, y: number): void;
  knock(x: number, y: number, byX: number, byY: number): void;
  strike(force: number): void;
  scroll(d: number, dt: number): void;
  advance(dt: number): number;
}
/** What `advance` says: it still moves, the back is in front, the ink changed, its edge can be seen, the clasp has fallen
 *  over the card, the straps just snapped back, there are sparks on the wall. */
export const [MOVES, BACK, INKED, EDGE, OVER, SNAP, SPARKS] = [1, 2, 4, 8, 16, 32, 64];
/** How the picture is written down, as in the crate: the head, then the slices of both straps. */
const [HEAD, SLICE, MOST] = [15, 9, 80];
/** A square of a spark: x, y, size, tone. */
const [SQUARE, SQUARES] = [4, 2200];
/** The cells of ink in a name, an ID, a level, a streak and badges, two rows each. */
export const INK = [26, 11, 5, 9, 12];

export interface Pose {
  /** The card's hole, and how the card hangs from it, in radians. */
  x: number;
  y: number;
  lean: number;
  turn: number;
  tip: number;
  /** How the hook leans. */
  hook: number;
  /** Where the light is on it, 0 in the middle. */
  light: number;
}

export async function lanyard() {
  // The file travels inside this script, which itself loads late: one request, and no fetch for a policy to refuse.
  const code = Uint8Array.from(atob(wasm.slice(wasm.indexOf(",") + 1)), (c) => c.charCodeAt(0));
  const x = (await WebAssembly.instantiate(code, {})).instance.exports as unknown as Exports;
  // It never asks for more memory, so these stay good.
  const out = new Float32Array(x.memory.buffer, x.out(), HEAD + MOST * SLICE);
  const squares = new Int16Array(x.memory.buffer, x.squares(), SQUARES * SQUARE);
  const cells = new Uint8ClampedArray(x.memory.buffer, x.ink(), INK.reduce((a, b) => a + b) * 8);
  return {
    x,
    get pose(): Pose {
      return { x: out[0], y: out[1], lean: out[2], turn: out[3], tip: out[4], hook: out[7], light: out[8] };
    },
    /** The straps' slices: how many are in the far one, all of them, and how hot each strap is, from 0 to 1. */
    get slices() {
      return { far: out[9], hot: [out[11], out[12]], all: out.subarray(HEAD, HEAD + (out[9] + out[10]) * SLICE) };
    },
    /** How hard the straps snapped back, from 0 to 1. */
    get snap() {
      return out[13];
    },
    get squares() {
      return squares.subarray(0, out[14] * SQUARE);
    },
    /** The ink of each field as a picture, one pixel a cell. */
    inks() {
      let at = 0;
      return INK.map((n) => new ImageData(cells.slice(at, (at += n * 8)), n, 2));
    },
  };
}
export type Lanyard = Awaited<ReturnType<typeof lanyard>>;

/** The portal from the wordmark, 7 by 9 cells, in the strap's two threads. */
const MARK = ["#######", "#.....#", "#..+..#", "#.+++.#", "#.+++.#", "#+++++#", "#.+++.#", "#..+..#", "#######"];

/** The cloth for each kind of card: its ground, its ribs, the threads along its sides, and the portal's two threads.
 *  The third is a light one. */
const CLOTHS = [
  ["#2a1838", "#341f45", "#f5b227", "#a8781a", "#f5b227"],
  ["#0e0c12", "#1a1720", "#b98a2c", "#6b5119", "#d9a83c"],
  ["#ece7f4", "#dcd4e8", "#8f6fb8", "#b39ad2", "#6a4a8c"],
  ["#6d1a45", "#7d2453", "#ffc2dc", "#d86a9f", "#ffe3ee"],
];

/** One repeat of the woven cloth, in device pixels. The far strap is the same cloth in the near one's shade. */
function weave([ground, rib, side, dark, light]: string[], wide: number, far: boolean) {
  const c = document.createElement("canvas");
  const cell = wide / 13;
  [c.width, c.height] = [Math.ceil(wide), Math.round(cell * 24)];
  const g = c.getContext("2d")!;
  const fill = (colour: string, x: number, y: number, w: number, h: number) => ((g.fillStyle = colour), g.fillRect(x, y, w, h));
  fill(ground, 0, 0, c.width, c.height);
  for (let y = 0; y < 24; y++) fill(rib, 0, y * cell, wide, cell * 0.34);
  for (const x of [cell, wide - cell * 1.6]) fill(side, x, 0, cell * 0.6, c.height);
  MARK.forEach((row, y) => [...row].forEach((ch, x) => ch !== "." && fill(ch === "#" ? dark : light, (x + 3) * cell, (y + 6) * cell, cell + 0.5, cell + 0.5)));
  if (far) fill("rgba(8, 4, 12, 0.42)", 0, 0, wide, c.height);
  return g.createPattern(c, "repeat")!;
}

/** Paints the straps on a canvas no bigger than where they can go. */
export function straps(cv: HTMLCanvasElement) {
  const g = cv.getContext("2d")!;
  let cloths: CanvasPattern[][] = [];
  let [wide, left, was] = [0, 0, 0];
  return {
    size(x: number, w: number, h: number, width: number, scale: number) {
      [cv.width, cv.height] = [Math.round(w * scale), Math.round(h * scale)];
      cv.style.cssText = `left:${x}px;width:${w}px;height:${h}px`;
      [left, wide] = [x * scale, width * scale];
      if (was !== wide) cloths = CLOTHS.map((c) => [true, false].map((far) => weave(c, wide, far)));
      was = wide;
    },
    /** `kind`: whose cloth. While another kind comes down the straps: which, and how far down it is, 0 to 1. */
    draw({ far, hot, all }: Lanyard["slices"], kind: number, next?: { kind: number; at: number }) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
      const long = [far * SLICE, all.length].map((end) => (end ? all[end - 3] + all[end - 2] : 0));
      for (let i = 0; i < all.length; i += SLICE) {
        const [a, b, c, d, e, f, from, len, dark] = all.subarray(i, i + SLICE);
        const strap = i < far * SLICE ? 0 : 1;
        g.setTransform(a, b, c, d, e - left, f);
        /** Fills from `y` to `z` along the strap, as far as that is in this slice. */
        const fill = (style: string | CanvasPattern, y: number, z: number) => {
          const [top, end] = [Math.max(from, y), Math.min(from + len, z)];
          if (end > top) ((g.fillStyle = style), g.fillRect(0, top, wide, end - top));
        };
        const down = next ? long[strap] * next.at : -Infinity;
        fill(cloths[kind][strap], down, Infinity);
        if (next) {
          fill(cloths[next.kind][strap], -Infinity, down);
          // What burns the one into the other: a few squares of fire, the brightest in front.
          TONES.forEach((tone, k) => fill(tone, down - wide * 0.34 * (k + 1), down - wide * 0.34 * k));
        }
        if (hot[strap] > 0.02) {
          // Drawn out, the cloth heats up: dark red first, then its threads burn gold.
          g.globalCompositeOperation = (next?.kind ?? kind) === 2 ? "multiply" : "lighter";
          fill(`rgba(255,${Math.round(70 + 110 * hot[strap])},${Math.round(20 + 40 * hot[strap])},${(hot[strap] * (g.globalCompositeOperation === "multiply" ? 0.95 : 0.62)).toFixed(2)})`, -Infinity, Infinity);
          g.globalCompositeOperation = "source-over";
        }
        if (dark >= 0.02) fill(`rgba(8,4,12,${dark.toFixed(2)})`, -Infinity, Infinity);
      }
    },
  };
}

/** The portal's own fire, from its middle out. */
const TONES = ["#fff6dc", "#f5b227", "#e08a35", "#c2452f", "#8a2138"];

/** Paints what a snap sets off, on a canvas that has no size, so no memory, while there is nothing on it. */
export function wall(cv: HTMLCanvasElement) {
  const g = cv.getContext("2d")!;
  let [w, h] = [0, 0];
  let quiet: DOMRect[] = [];
  const said = (x: number, y: number) => quiet.some((r) => x > r.x && x < r.right && y > r.y && y < r.bottom);
  return {
    /** `words` is where there is something to read: the sparks go round it. */
    size: (width: number, height: number, words: DOMRect[]) => void ([w, h, quiet] = [width, height, words]),
    draw(squares: Int16Array) {
      if (!squares.length) return void (cv.width && (cv.width = cv.height = 0));
      if (cv.width !== w || cv.height !== h) [cv.width, cv.height] = [w, h];
      else g.clearRect(0, 0, w, h);
      TONES.forEach((tone, k) => {
        g.fillStyle = tone;
        for (let i = 0; i < squares.length; i += SQUARE) {
          const [x, y, size, of] = squares.subarray(i, i + SQUARE);
          if (of === k && !said(x + size / 2, y + size / 2)) g.fillRect(x, y, size, size);
        }
      });
    },
  };
}
