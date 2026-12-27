// Spec 077 C11: the ground of an answer. It is drawn at the portal's art pixel, and a new answer's
// ground turns over a tile of the page's dots at a time, from where the question was pressed, through
// the portal's own colours. Lengths here are drawn pixels unless they say CSS.
import { RAMP } from "./ramp";

/** CSS px to a drawn one, and drawn ones to a tile of the page's dots. */
export const ART = 3;
const TILE = 5;
const SPREAD_MS = 700;
/** The part of the spread a tile spends burning. */
const BURN = 0.12;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => n / 16);
const bayer = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)];

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** `a` with `k` of `b` in it, as a pixel. */
const mix = (a: string, b: string, k: number) => {
  const [p, q] = [rgb(a), rgb(b)];
  const [r, g, u] = p.map((v, i) => Math.round(v + (q[i] - v) * k));
  return ((255 << 24) | (u << 16) | (g << 8) | r) >>> 0;
};
const FIRE = RAMP.map((c) => mix(c, c, 0));
const VOID = "#0d0710";

export type Box = { x: number; y: number; w: number; h: number };
/** How far a stepped corner cuts into each line, from the edge inwards. */
const CORNER = [5, 3, 2, 1, 1];
const inside = (x: number, y: number, b: Box) => {
  const [dx, dy] = [Math.min(x - b.x, b.x + b.w - 1 - x), Math.min(y - b.y, b.y + b.h - 1 - y)];
  return dx >= 0 && dy >= 0 && dx >= (CORNER[dy] ?? 0);
};

/** The finished ground: the topic's colour, darker towards the bottom, with the dark screen the answer
 *  plays on, or a sprite as large as fits for an answer in words. */
export function picture(w: number, h: number, colour: string, screen?: Box, sprite?: readonly string[]): Uint32Array {
  const [base, dark, light, bright] = [mix(colour, colour, 0), mix(colour, "#1d0f21", 0.13), mix(colour, "#fff6dc", 0.24), mix(colour, "#fff6dc", 0.55)];
  const [ink, dot] = [mix(VOID, VOID, 0), mix(VOID, "#f5b227", 0.14)];
  const all = { x: 0, y: 0, w, h };
  const cell = Math.floor(Math.min(w * (w < 250 ? 0.7 : 0.33), h * 0.72) / 12);
  const [sx, sy] = [w - 12 * cell - 2 * TILE, h - 12 * cell - 2 * TILE];
  const out = new Uint32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!inside(x, y, all)) continue;
      const mark = sprite?.[Math.floor((y - sy) / cell)]?.[Math.floor((x - sx) / cell)];
      out[y * w + x] =
        screen && inside(x, y, screen) ? ((x - screen.x) % TILE === 2 && (y - screen.y) % TILE === 2 ? dot : ink)
        : mark === "#" ? light
        : mark === "+" ? bright
        : (y / h) * 1.3 - 0.75 > bayer(x, y) ? dark
        : base;
    }
  return out;
}

/** When each tile turns, 0 to 1: the nearest to ox, oy first, with the dither on top. */
export function order(w: number, h: number, ox: number, oy: number) {
  const cols = Math.ceil(w / TILE);
  const rows = Math.ceil(h / TILE);
  const far = Array.from({ length: cols * rows }, (_, i) => Math.hypot((i % cols) * TILE + 2 - ox, Math.floor(i / cols) * TILE + 2 - oy));
  const near = Math.min(...far);
  const span = Math.max(...far) - near;
  return { cols, turn: far.map((d, i) => (1 - BURN) * (0.76 * ((d - near) / span) + 0.24 * bayer(i % cols, Math.floor(i / cols)))) };
}

/** Draws `pic` on the canvas: at once, or spreading from `from`. Returns the stop function. */
export function lay(canvas: HTMLCanvasElement, w: number, h: number, pic: Uint32Array, from?: { x: number; y: number }, done?: () => void) {
  canvas.width = w;
  canvas.height = h;
  canvas.style.width = `${w * ART}px`;
  canvas.style.height = `${h * ART}px`;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(w, h);
  const px = new Uint32Array(image.data.buffer);
  if (!from) {
    px.set(pic);
    ctx.putImageData(image, 0, 0);
    return () => {};
  }
  const { cols, turn } = order(w, h, from.x, from.y);
  const left = new Set(turn.keys());
  let raf = 0;
  let start = 0;
  const tick = (now: number) => {
    start ||= now;
    const k = Math.min(1, (now - start) / SPREAD_MS);
    const t = k * (0.45 + k * (1.1 - 0.55 * k));
    for (const i of left) {
      const hot = (t - turn[i]) / BURN;
      if (hot < 0) continue;
      const [x0, y0] = [(i % cols) * TILE, Math.floor(i / cols) * TILE];
      for (let y = y0; y < Math.min(h, y0 + TILE); y++)
        for (let x = x0; x < Math.min(w, x0 + TILE); x++) {
          const p = y * w + x;
          px[p] = hot >= 1 || !pic[p] ? pic[p] : FIRE[Math.max(0, Math.min(4, Math.floor((1 - hot) * 4.6 + bayer(x, y) * 0.8)))];
        }
      if (hot >= 1) left.delete(i);
    }
    ctx.putImageData(image, 0, 0);
    if (k < 1) raf = requestAnimationFrame(tick);
    else done?.();
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}
