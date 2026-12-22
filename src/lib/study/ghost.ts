// Racing your own best Quiz run (spec 066 C18–C20). A ghost is a finished run: what was dealt, and each answer
// with its time. A race deals the same again and compares clocks. Pure, so the rules are tested apart from
// the session.
import type { Entry } from "../dueQueue";
import type { Deck } from "../api";
import type { Answer, Face } from "./game";

/** One card as the run showed it, in the order dealt. Its text is kept to tell when the card has changed. */
export type Deal = { deck: string; card: string; front: string; back: string; face: Face; claim?: { claim: string; truth: boolean }; options?: string[] };
/** One answer. `deal` is the card's place in `deals`; a missed card comes back, so it has two. */
export type Step = { deal: number; answer: Answer; secs: number };
/** `at` is when it was run, in Unix seconds. */
export type Ghost = { at: number; deals: Deal[]; steps: Step[] };

/** Seconds a miss adds. It is more than a guess saves, so racing through the cards doesn't win. */
export const MISS_SECS = 10;

/** The run's clock at each card finished: answered right, or missed and answered when it came back. */
export function marks(steps: readonly Step[]): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  let t = 0;
  for (const s of steps) {
    t += s.secs + (s.answer === "miss" ? MISS_SECS : 0);
    if (s.answer !== "miss" || seen.has(s.deal)) out.push(t);
    seen.add(s.deal);
  }
  return out;
}

const finished = (g: Ghost) => g.deals.length > 0 && marks(g.steps).length === g.deals.length;

/** How far the ghost was, 0 to 1, when its clock read `secs`: the second bar. */
export const ghostAt = (g: Ghost, secs: number): number => marks(g.steps).filter((t) => t <= secs).length / g.deals.length;

/** Seconds ahead of the ghost (behind is negative) at the last card finished, or null before the first. */
export function lead(g: Ghost, mine: readonly Step[]): number | null {
  const n = marks(mine).length;
  return n ? marks(g.steps)[n - 1] - marks(mine)[n - 1] : null;
}

/**
 * Whether a finished run takes the ghost's place. The first one does. After that it has to be a race, the same
 * cards in the same order, and finish sooner: runs over different cards can't be compared.
 */
export function beats(run: Ghost, ghost: Ghost | null): boolean {
  if (!finished(run)) return false;
  if (!ghost) return true;
  const cards = (g: Ghost) => JSON.stringify(g.deals.map((d) => [d.deck, d.card]));
  return cards(run) === cards(ghost) && lead(ghost, run.steps)! > 0;
}

/** The ghost's cards to deal again, in its order, or null when one was edited or removed and the ghost is retired. */
export function replay(g: Ghost, decks: readonly Deck[]): Entry[] | null {
  if (!finished(g)) return null;
  const out: Entry[] = [];
  for (const d of g.deals) {
    const deck = decks.find((x) => x.id === d.deck);
    const card = deck?.cards.find((c) => c.id === d.card);
    if (!deck || !card || card.front !== d.front || card.back !== d.back) return null;
    out.push({ deck, card });
  }
  return out;
}
