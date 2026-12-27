// Spec 077 C21: turns the page's one sound on and off. Off until it is asked for, and off again on the next visit.
// The parts of the page say where the visitor is and what happens; who plays then is up to the `theme`.
import type { Cue, Mix } from "./theme";

export const sound = $state({ on: false });

/** Where the visitor is: `k` of the way from one place of the theme to another, and how open it sounds, 0 to 1. */
export type Spot = { from: string; to: string; k: number; open: number };
/** Each part of the page that moves on its own keeps this up to date while it is drawn. */
export const spots: Record<string, Spot> = {};

type Band = { ctx: AudioContext; level: GainNode; play: ReturnType<(typeof import("./theme"))["theme"]>; blend: (a: string, b: string, k: number) => Mix };
let band: Band | null = null;
let loading: Promise<Band> | null = null;
let every = 0;
let rest = 0;

async function open(): Promise<Band> {
  // A browser lets a page start its sound only from a press, so the context is made right in it.
  const ctx = new AudioContext();
  try {
    const { theme, blend } = await import("./theme");
    const level = ctx.createGain();
    level.gain.value = 0;
    level.connect(ctx.destination);
    return { ctx, level, play: theme(ctx, level), blend };
  } catch (e) {
    // The next press makes another, and a browser allows only a few.
    void ctx.close();
    throw e;
  }
}

/** The part of the page in the middle of the window. */
function where(): Spot | null {
  const mid = innerHeight * 0.5;
  for (const el of document.querySelectorAll<HTMLElement>("[data-sound]")) {
    const r = el.getBoundingClientRect();
    if (r.top > mid || r.bottom < mid) continue;
    const name = el.dataset.sound!;
    return spots[name] ?? { from: name, to: name, k: 0, open: 0.5 };
  }
  return { from: "rest", to: "rest", k: 0, open: 0.35 };
}

let looks = 0;
function step() {
  if (!band || band.ctx.state !== "running") return;
  // The page is asked five times a second; the band itself never waits for it.
  if (looks++ % 5 === 0) {
    const w = where();
    if (w) band.play.set(band.blend(w.from, w.to, w.k), w.open, band.ctx.currentTime);
  }
  band.play.play(band.ctx.currentTime);
}

/** Fades in or out, with the button and with the tab. */
export function settle() {
  if (!band) return;
  const { ctx, level } = band;
  const heard = sound.on && !document.hidden;
  clearInterval(every);
  clearTimeout(rest);
  level.gain.setTargetAtTime(+heard, ctx.currentTime, heard ? 0.35 : 0.2);
  // It plays on while it fades.
  every = window.setInterval(step, 40);
  if (heard) void ctx.resume();
  else rest = window.setTimeout(() => (clearInterval(every), void ctx.suspend()), 1400);
}

export async function toggle(on = !sound.on) {
  sound.on = on;
  if (on && !band) {
    try {
      band = await (loading ??= open());
    } catch {
      // No sound here, or no signal to fetch it: the button goes back.
      loading = null;
      sound.on = false;
      return;
    }
  }
  if (sound.on) cue({ is: "sign" });
  settle();
}

/** Something happened. Silent unless the sound is on. */
export function cue(c: Cue) {
  if (band && sound.on) band.play.cue(c, band.ctx.currentTime);
}
