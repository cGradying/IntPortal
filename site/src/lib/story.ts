// Spec 077 C10: the story one phone tells as the page scrolls. Every chapter is something the app
// does today (content/features.ts).
import type { Gesture } from "$app_lib/lar/sprite";
import { fresh, play, TIERS } from "$app_lib/study/game";
import type { ScreenId } from "./phone/screens";

export type Chapter = {
  id: string;
  /** The stage's colour, one of the app's subject colours; none is the void. */
  colour?: string;
  /** What its ground is drawn in: two of shade, two darker, its own colour (`OWN`), three lighter, then the spark (story/ground.ts). */
  tones: string[];
  title: string;
  body: string;
  /** The app's screen it is about, and what it shows. */
  screen: ScreenId;
  alt: string;
  gesture: Gesture;
};

/** Where a chapter's own colour is in its tones. */
export const OWN = 4;

export const CHAPTERS: Chapter[] = [
  {
    id: "today",
    tones: ["#040205", "#050306", "#070409", "#090510", "#0b0710", "#25101f", "#4a1826", "#7a1c2c", "#f5b227"],
    title: "Everything SIS has, and the parts it never had.",
    body: "Today opens on the class you're in, how long is left, and what's due.",
    screen: "today",
    alt: "Today: the campus, 18 minutes left in class, and three things due",
    gesture: "wave",
  },
  {
    id: "free",
    tones: ["#3d5da0", "#5074bb", "#6489cf", "#7095d8", "#7ea3e0", "#a3c0ee", "#cfe0fb", "#e8f0ff", "#fff6dc"],
    colour: "#7ea3e0",
    title: "See your free hours.",
    body: "The time between classes shows up as time you can use.",
    screen: "schedule",
    alt: "Monday's classes, with 1h 30m free between two of them",
    gesture: "point",
  },
  {
    id: "paste",
    tones: ["#9c4a41", "#bb6150", "#d2745d", "#dc7c66", "#e8866f", "#f2a58f", "#fccab8", "#ffe3d8", "#fff6dc"],
    colour: "#e8866f",
    title: "Paste the chat. Get the deadlines.",
    body: "Dates in a message become a list, next to what's due on eMabini.",
    screen: "paste",
    alt: "The Due card, holding the two deadlines from the message",
    gesture: "reach",
  },
  {
    id: "game",
    tones: ["#6f4594", "#895ba9", "#a172c1", "#a97dc8", "#b58ad0", "#cba9e2", "#e6d2f4", "#f5ebfb", "#fff6dc"],
    colour: "#b58ad0",
    title: "Study like it's a game.",
    body: "Right answers in a row multiply your score. Cards come back just before you'd forget them.",
    screen: "game",
    alt: "A Data Structures card in the study game: Big-O of merge sort",
    gesture: "thumbs",
  },
  {
    id: "grade",
    tones: ["#256b57", "#37896e", "#48a585", "#53b190", "#5fbf9c", "#8dd8bd", "#c6f0e2", "#e4faf3", "#fff6dc"],
    colour: "#5fbf9c",
    title: "Know the grade you need.",
    body: "Set a target, and see what the rest of the term has to be.",
    screen: "grades",
    alt: "Grades: a GPA of 1.28, its trend, and a target to set",
    gesture: "point",
  },
];

/** Screens of scrolling each chapter gets. */
export const SPAN = 1.7;
/** The part of a chapter's scrolling that moves to the next one; the rest plays its own scene. */
const MOVE = 0.3;

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Where the story is, `q` chapters after the first one settled: the chapter it leaves and how
 *  far it is to the next, 0 to 1. The last chapter has nowhere to go. */
export function at(q: number, count = CHAPTERS.length): { from: number; t: number } {
  const from = clamp(Math.floor(q), 0, count - 1);
  return { from, t: from === count - 1 ? 0 : clamp((q - from - (1 - MOVE)) / MOVE) };
}

/** How far chapter `i`'s own scene has played: 0 as it starts to arrive, 1 as it starts to leave. */
export const played = (q: number, i: number) => clamp(q - i + MOVE);

/** Ten right answers, a little slower than the bonus asks for: the app's own scoring. */
export const RUN = Array.from({ length: 11 }).reduce<ReturnType<typeof fresh>[]>((all) => [...all, all.length ? play(all.at(-1)!, "right", 6, "choice").run : fresh()], []);
/** How many of them are in once the study game has played `s` of its scene. */
export const answers = (s: number) => 10 * clamp((s - RUNS) / LONG);
/** When the run starts, once the first card has been read and turned over, and how long it is. */
const [RUNS, LONG] = [0.4, 0.42];

/** When each marked word of the message leaves it, and how long it is on its way to the list (story/Paste.svelte). */
export const SENT = [0.3, 0.37, 0.54, 0.61];
export const WAY = 0.22;

/** A soft beat: up at once, then slowly away. 1 at its height, a sixth of the way in. */
const beat = (x: number) => (x > 0 ? x * 6 * Math.exp(1 - x * 6) : 0);

/** The phone's screen is the stage's lamp: where its light comes from in chapter `i`, in halves of the phone
 *  from its middle, and how strong it is. It follows what happens on the screen. */
export function lamp(i: number, s: number): [x: number, y: number, power: number] {
  const on = smooth(0, 0.3, s);
  const run = answers(s);
  return {
    // It burns down with the minutes left in class, and sinks to what is due.
    today: [0.2, -0.15 + 0.4 * smooth(0.56, 0.78, s), on * (1.1 - 0.35 * smooth(0.46, 0.86, s))],
    // Down the day, a little stronger with every gap that opens.
    free: [0, -0.1 + 0.5 * smooth(0.34, 0.78, s), on * (0.6 + 0.45 * smooth(0.34, 0.78, s))],
    // A beat for every word that lands on the list.
    paste: [0, 0.25, on * (0.7 + 0.3 * SENT.reduce((n, at) => n + beat((s - at - WAY) * 4), 0))],
    // A beat for every right answer, and stronger with the run.
    game: [0, -0.1, on * (0.6 + 0.05 * run + (run > 0.5 && run < 10 ? 0.2 * beat((run + 0.5) % 1) : 0))],
    // Along the bar with the target.
    grade: [-0.5 + 0.75 * smooth(0.5, 0.86, s), 0.35, on * (0.7 + 0.4 * smooth(0.5, 0.86, s))],
  }[CHAPTERS[i].id] as [number, number, number];
}

/** The stage inverts each time the bonus goes up: a wave leaves the phone, and what it has passed over an
 *  odd number of times is inverted. The rims of the waves, as a share of the way to the far corner. The
 *  last one leaves with the chapter, ahead of the next one's colour. */
export function waves(s: number, leaving: number): number[] {
  const hit = (n: number) => RUNS + (LONG / 10) * (n - 0.5);
  const out = (k: number) => 1 - (1 - clamp(k)) ** 2;
  return [...TIERS.map((n) => out((s - hit(n)) / 0.17)), clamp(leaving * 1.9)].filter((r) => r > 0);
}

/** A disc in whole tiles, as an SVG path: its rim is the page's own dots. Past the far corner it is the whole stage. */
export function disc(cx: number, cy: number, r: number, far: number, w: number, h: number, tile = 15): string {
  if (r >= far) return `M0 0H${w}V${h}H0Z`;
  const [x, y] = [cx, cy].map((v) => Math.round(v / tile) * tile);
  const n = Math.floor(r / tile);
  const half = Array.from({ length: 2 * n }, (_, i) => Math.round(Math.sqrt(Math.max(0, r * r - ((i + 0.5 - n) * tile) ** 2)) / tile) * tile);
  const side = (sign: number, rows: number[]) => rows.map((i) => `H${x + sign * half[i]}V${y + (i + (sign > 0 ? 1 : 0) - n) * tile}`).join("");
  const down = half.map((_, i) => i);
  return n ? `M${x} ${y - n * tile}${side(1, down)}${side(-1, down.reverse())}Z` : "";
}
