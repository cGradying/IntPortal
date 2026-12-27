/** The SIS ramp, dark to light (spec 010): the portal's fire, and what LAR carries out of it. */
export const RAMP = ["#3b1220", "#7a1c2c", "#b5412a", "#e08a35", "#f3cf6a"];

/** The same from its middle out, as numbers. */
export const FIRE = [...RAMP].reverse().map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
/** The portal's own dither, 4 by 4. */
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Paints a picture that burns away, a pixel a cell: `dark` until it is a cell's time (`when`), then fire for as long as
 *  `hot`, then nothing, so what lies under it shows. */
export function burn(out: Uint8ClampedArray, dark: Uint8ClampedArray, when: Float32Array, hot: number, p: number) {
  for (let i = 0; i < when.length; i++) {
    const k = (p - when[i]) / hot;
    const c = k < 0 ? dark.subarray(i * 4, i * 4 + 4) : k < 1 ? FIRE[Math.floor(k * FIRE.length)] : null;
    for (let j = 0; j < 3; j++) out[i * 4 + j] = c ? c[j] : 0;
    out[i * 4 + 3] = c ? (c[3] ?? 255) : 0;
  }
}
