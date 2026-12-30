// Spec 080 C2: the opening runs on its own clock. The page's scroll takes the title away and starts it; from there
// it plays by itself, faster if the visitor scrolls on, and backwards if they go back up to the title.
import { clamp } from "../../story";

/** What happens when, in ms: the first bubble comes apart at 0, the last pixel is in the glass by `hush`. */
export const T = { gather: 420, hush: 2200, open: 2380, parts: 2420, end: 3700 };
/** The share of the first screen that belongs to the scroll; the rest is the clock's. */
export const ENTER = 0.35;
/** How far back up the page has to go before it runs backwards, in px: a trackpad's bounce doesn't. */
const SLACK = 48;

/** Where the page is, in px of scrolling: `from` starts the opening, and by `to` the first chapter wants to begin. */
export type Way = { from: number; to: number };

/** How fast it runs: 1 is its own pace. It hurries as far as the page is ahead of it. */
export const pace = (ms: number, px: number, { from, to }: Way) => 1 + 2.4 * clamp((px - from) / (to - from) - ms / T.end - 0.1, 0, 0.9) + (px >= to ? 0.8 : 0);

/** The clock, `dt` ms later. */
export function tick(ms: number, px: number, way: Way, dt: number) {
  if (ms ? px < way.from - SLACK : px < way.from) return Math.max(0, ms - dt * 4.4);
  return Math.min(T.end, ms + dt * pace(ms, px, way));
}

/** How far the first screen has come, 0 to 1: the scroll's share, then the clock's. */
export const share = (ms: number, px: number, { from }: Way) => (ms ? ENTER + (1 - ENTER) * (ms / T.end) : Math.min(ENTER - 1e-6, ENTER * clamp(px / from)));

/** When each bubble turns into its own pixels, the nearest to the phone first. `far`: how far each of them is from it. */
export function falls(far: number[]) {
  const out: number[] = [];
  far.map((d, i) => [d, i]).sort((a, b) => a[0] - b[0]).forEach(([, i], rank) => (out[i] = 340 * Math.sqrt(rank / Math.max(1, far.length - 1))));
  return out;
}
/** How long a pixel may wait in its bubble once that has come apart, and how long it is on its way: at least, and up to so much more. */
export const WAIT = 620;
export const WAY = [900, 260];
