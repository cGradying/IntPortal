// Spec 077 C21: what the scrolling story sounds like. It only says where the story is and what just happened in
// it; the page's one theme (theme.ts) plays it.
import { answers, CHAPTERS, clamp, SENT, smooth, WAY } from "../story";
import type { Cue } from "./theme";
import type { Spot } from "./sound.svelte";

/** By here the slider of the last chapter has reached its target. */
const REACHED = 0.86;

/** On the first screen: `p` of the way to the first chapter. The chat is far away and comes nearer. It falls apart
    from about OPENS on, and from PORTAL on the app is there and the first chapter's players come in. */
const OPENS = 0.35;
const PORTAL = 0.75;
export const intro = (p: number): Spot =>
  p < PORTAL
    ? { from: "chat", to: "opening", k: smooth(OPENS - 0.05, OPENS + 0.15, p), open: 0.45 * smooth(0, OPENS, p) - 0.15 * smooth(OPENS, PORTAL, p) }
    : { from: "opening", to: "today", k: smooth(PORTAL, 1, p), open: 0.3 + 0.1 * smooth(PORTAL, 1, p) };

/** In the story: `t` of the way from chapter `from` to the next, and how much of the game is played. */
export function chapter(from: number, t: number, game: number): Spot {
  const to = Math.min(CHAPTERS.length - 1, from + 1);
  return { from: CHAPTERS[from].id, to: CHAPTERS[to].id, k: smooth(0, 1, t), open: clamp(0.4 + 0.06 * (from + t) + 0.03 * answers(game) * (CHAPTERS[from].id === "game" ? 1 : 0)) };
}

/** Tells what happened since the last frame: an answer, a word that landed, the target reached. */
export function listener(cue: (c: Cue) => void) {
  let was: { right: number; landed: number; reached: boolean } | null = null;
  return (played: Record<string, number>) => {
    const now = { right: Math.round(answers(played.game ?? 0)), landed: SENT.filter((s) => (played.paste ?? 0) >= s + WAY).length, reached: (played.grade ?? 0) >= REACHED };
    // Only forwards, and one at a time however fast the page goes by.
    if (was && now.right === was.right + 1) cue({ is: "climb", n: now.right });
    if (was && now.landed > was.landed) cue({ is: "note", at: now.landed / SENT.length, loud: 1.2 });
    if (was && now.reached && !was.reached) cue({ is: "build" });
    was = now;
  };
}
