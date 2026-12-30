// Spec 080 C4: the portal on the phone's glass, in squares of the portal's fire. It fills as the pixels come in, holds its
// breath in one bright point, and opens from the middle outwards: where it is open, the app shows.
import { BAYER, FIRE } from "../../ramp";
import { clamp, smooth } from "../../story";
import { T } from "./clock";

/** A square of it, in px. */
export const CELL = 4;
/** How long it takes to open all the way, in ms. */
export const OPENS = 760;
/** Cream, then the fire from its middle out. */
const HOT = [[255, 246, 220], ...FIRE];
const NIGHT = [13, 8, 18];

export function portal(canvas: HTMLCanvasElement) {
  const pen = canvas.getContext("2d")!;
  let image: ImageData;
  /** Of every square: how far out it is (1 at the glass's edge), how deep in the current, its dither, and its colour at rest. */
  let [out, wind, dither] = [0, 1, 2].map(() => new Float32Array());
  /** How the current sways, by column and by row. */
  let [across, down] = [0, 1].map(() => new Float32Array());
  let rest = new Uint8ClampedArray();
  let shown = NaN;

  return {
    size(w: number, h: number) {
      const [cols, rows] = [Math.max(1, Math.round(w / CELL)), Math.max(1, Math.round(h / CELL))];
      [canvas.width, canvas.height] = [cols, rows];
      image = pen.createImageData(cols, rows);
      [out, wind, dither] = [0, 1, 2].map(() => new Float32Array(cols * rows));
      [across, down] = [new Float32Array(cols), new Float32Array(rows)];
      rest = new Uint8ClampedArray(cols * rows * 4).fill(255);
      for (let i = 0; i < out.length; i++) {
        const [cx, cy] = [i % cols, Math.floor(i / cols)];
        const [x, y] = [((cx + 0.5) / cols) * 2 - 1, ((cy + 0.5) / rows) * 2 - 1];
        out[i] = (Math.abs(x) ** 2.6 + Math.abs(y) ** 2.6) ** (1 / 2.6);
        const r = Math.hypot(x * (cols / rows), y);
        wind[i] = 3.4 * Math.log(r + 0.16);
        dither[i] = (BAYER[(cy % 4) * 4 + (cx % 4)] + 0.5) / 16;
        // The night of the glass, with the portal's glow at its top.
        const glow = 0.55 * Math.max(0, 1 - Math.hypot((x * 0.5 - 0.1) / 1.2, (y * 0.5 + 0.5) / 0.46) / 0.7);
        NIGHT.forEach((v, k) => (rest[i * 4 + k] = v + ([122, 28, 44][k] - v) * glow));
      }
      shown = NaN;
    },
    draw(ms: number) {
      if (ms === shown) return;
      shown = ms;
      const { data } = image;
      const s = (ms - T.gather) / 1000;
      // Light runs down into the middle, in soft folds like the pixels that bring it.
      const runs = 2.2 * s + 1.1 * Math.max(0, s) ** 2;
      const cols = across.length;
      for (let i = 0; i < cols; i++) across[i] = 1.15 * Math.sin((i * CELL) / 46 + s * 1.3) + runs;
      for (let i = 0; i < down.length; i++) down[i] = 1.35 * Math.sin((i * CELL) / 88 - s * 1.1);
      const full = smooth(T.gather + 200, T.hush, ms);
      const hush = smooth(T.hush, T.open - 20, ms);
      const k = clamp((ms - T.open) / OPENS);
      // Quick at first, and soft into the glass's edge.
      const iris = ms > T.open ? 0.04 + 1.5 * (1 - (1 - k) ** 2.4) : 0;
      const rim = 0.34 * (1 - 0.5 * k);
      for (let i = 0; i < out.length; i++) {
        const d = dither[i];
        const o = i * 4;
        const r = out[i];
        let v = -1;
        if (iris) {
          const past = (r - iris) / rim + (d - 0.5) * 0.5;
          if (past < 0) {
            data[o + 3] = 0;
            continue;
          }
          v = past < 1 ? past * 4.4 : -1;
        }
        if (v < 0 && full) {
          // Brighter towards the middle and as more of them are in.
          const row = (i / cols) | 0;
          const fold = 0.5 + 0.5 * Math.sin(wind[i] + across[i - row * cols] + down[row]);
          let light = full * (1.18 - r * (1.25 - 0.45 * full)) * (0.62 + 0.46 * fold) + full * full * 0.42 * Math.max(0, 1 - r * 2.2);
          // One held breath: all of it goes into one point.
          if (hush) light = light * (1 - hush) + hush * Math.max(0, 1.5 - r * (9 - 3 * hush));
          if (iris) light *= 1 - k;
          const tone = 5.2 * (1 - light) + (d - 0.5) * 1.3;
          if (tone < 5) v = Math.max(0, tone);
        }
        const c = v >= 0 && v < HOT.length ? HOT[Math.floor(v)] : null;
        data[o] = c ? c[0] : rest[o];
        data[o + 1] = c ? c[1] : rest[o + 1];
        data[o + 2] = c ? c[2] : rest[o + 2];
        data[o + 3] = 255;
      }
      pen.putImageData(image, 0, 0);
    },
  };
}
