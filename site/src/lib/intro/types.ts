// Spec 077 C19: the first screen. The story's own phone is on it from the first frame, and an intro says
// where that phone is while the page scrolls to the first chapter, and what happens round it.
import type { Component } from "svelte";

/** The phone's middle from the stage's middle in px, its turns in degrees; at scale 1 it is as big as in the story. */
export type Pose = { x: number; y: number; rx: number; ry: number; rz: number; scale: number };

export type Room = {
  /** The stage, in px. */
  W: number;
  H: number;
  /** How much of the stage shows before the page scrolls: the beta bar and the menu push it down. */
  fold: number;
  /** How much of its top the site's bar takes. */
  nav: number;
  /** The words stand beside the phone; otherwise above or below it. The same as in the styles. */
  wide: boolean;
  /** The phone at scale 1, and the frame round its screen. */
  pw: number;
  ph: number;
  pad: number;
  /** The box round the page's words before the page scrolls, from the stage's top left: x, y, width, height. */
  words: [number, number, number, number];
  /** Where the first chapter has it. `pose` ends here. */
  end: Pose;
  /** The top of the first chapter's text, once it is in place. */
  next: number;
  /** How far the page scrolls before the first chapter, in px. */
  lead: number;
};

export type Run = {
  /** Called before the first `pose`, and whenever the window or the words change size. */
  size(room: Room): void;
  /** How far the first screen has come, 0 to 1. `px`: how far the page is scrolled, `seen`: the same, eased; `dt` in ms since the
   *  last frame, below 0 on the first one and after a jump. The first chapter waits until it is 1. */
  time(px: number, seen: number, dt: number): number;
  /** `p`: how far the page has scrolled through the intro, 0 to 1; `now` in ms. */
  pose(p: number, now: number): Pose;
  /** Everything else that moves, after the phone has its place. Called every frame while p < 1, and once at 1. */
  draw(p: number, now: number, pose: Pose): void;
  /** The phone's own light on the stage, 0 to 1; without it, it comes up with the first chapter. */
  lamp?(p: number, now: number): number;
  /** A ring of light on the page's dots, from the phone's middle: its radius in px, and how strong it is, 0 to 1. */
  ring?(): [radius: number, strength: number];
  /** Something is going on that LAR stares at. */
  busy?(): boolean;
  stop(): void;
};

export type Intro = {
  name: string;
  /** Screens of scrolling it takes. */
  length: number;
  /** Behind the phone and the words, on the phone's screen, and in front of the phone. */
  Behind?: Component;
  Glass?: Component;
  Front?: Component;
  /** `stage` holds all of it: `.phone`, `.glass`, `.words` with the page's heading, line, button and small print. */
  start(stage: HTMLElement): Run;
};

export const between = (a: Pose, b: Pose, k: number): Pose => ({
  x: a.x + (b.x - a.x) * k,
  y: a.y + (b.y - a.y) * k,
  rx: a.rx + (b.rx - a.rx) * k,
  ry: a.ry + (b.ry - a.ry) * k,
  rz: a.rz + (b.rz - a.rz) * k,
  scale: a.scale + (b.scale - a.scale) * k,
});

export const placed = (p: Pose) =>
  `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) rotateX(${p.rx.toFixed(2)}deg) rotateY(${p.ry.toFixed(2)}deg) rotateZ(${p.rz.toFixed(2)}deg) scale3d(${p.scale.toFixed(4)}, ${p.scale.toFixed(4)}, ${p.scale.toFixed(4)})`;

/** A 3 by 3 matrix, row by row. */
export type M3 = [number, number, number, number, number, number, number, number, number];

/** From a point on the phone, from its middle, to where it is seen on the stage, from the stage's middle: the
 *  turns and the stage's perspective of `d` px together. The same order as `placed`. */
export function seen(p: Pose, d: number): M3 {
  const [x, y, z] = [p.rx, p.ry, p.rz].map((v) => (v * Math.PI) / 180);
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  const s = p.scale;
  return [
    s * cy * cz, -s * cy * sz, p.x,
    s * (cx * sz + sx * sy * cz), s * (cx * cz - sx * sy * sz), p.y,
    (-s * (sx * sz - cx * sy * cz)) / d, (-s * (sx * cz + cx * sy * sz)) / d, 1,
  ];
}

/** Where a point on the phone, in px from its middle, is on the stage, in px from the stage's middle. */
export function on(p: Pose, d: number, x: number, y: number) {
  const m = seen(p, d);
  const w = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
}
