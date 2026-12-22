import { describe, expect, it } from "vitest";
import { beats, ghostAt, lead, marks, MISS_SECS, replay, type Deal, type Ghost, type Step } from "./ghost";
import type { Card, Deck } from "../api";
import type { Answer } from "./game";

const card = (id: string): Card => ({ id, front: `f${id}`, back: `b${id}`, accepted: [], memory: { stability: 0, difficulty: 0, due: 0, last_review: null, reps: 0, lapses: 0 } });
const deck = (id: string, ...cards: string[]): Deck => ({ id, name: id, subject: null, cards: cards.map(card) });
const deal = (card: string, deck = "d"): Deal => ({ deck, card, front: `f${card}`, back: `b${card}`, face: "choice", options: ["x", "y", "z", `b${card}`] });
const step = (deal: number, secs: number, answer: Answer = "right"): Step => ({ deal, answer, secs });
const run = (steps: Step[], cards = ["3", "1", "2"]): Ghost => ({ at: 0, deals: cards.map((c) => deal(c)), steps });

// Card 1 is missed, and comes back last.
const GHOST = run([step(0, 4), step(1, 3, "miss"), step(2, 5), step(1, 2)]);

describe("the race's clock (C19)", () => {
  it("counts the time on each card, and ten seconds for a miss", () => {
    expect(marks(GHOST.steps)).toEqual([4, 4 + 3 + MISS_SECS + 5, 24]);
    expect(marks([step(0, 1, "miss"), step(0, 1, "miss")])).toEqual([22]);
    expect(marks([step(0, 2, "hard")])).toEqual([2]);
  });

  it("shows where the ghost was at that moment", () => {
    expect([0, 3.9, 4, 21.9, 22, 24, 99].map((t) => ghostAt(GHOST, t))).toEqual([0, 0, 1 / 3, 1 / 3, 2 / 3, 1, 1]);
  });

  it("says how far ahead at the last card finished", () => {
    expect(lead(GHOST, [])).toBeNull();
    expect(lead(GHOST, [step(0, 1, "miss")])).toBeNull();
    expect(lead(GHOST, [step(0, 6)])).toBe(-2);
    expect(lead(GHOST, [step(0, 6), step(1, 6)])).toBe(10);
  });
});

describe("the best run is kept (C18, C19)", () => {
  it("keeps the first finished run, then only a faster one", () => {
    expect(beats(GHOST, null)).toBe(true);
    expect(beats(GHOST, GHOST)).toBe(false);
    expect(beats(run([step(0, 8), step(1, 8), step(2, 7.9)]), GHOST)).toBe(true);
    expect(beats(run([step(0, 8), step(1, 8), step(2, 8.1)]), GHOST)).toBe(false);
  });

  it("a run left halfway never counts", () => {
    expect(beats(run([step(0, 1), step(1, 1)]), null)).toBe(false);
    expect(beats(run([step(0, 1), step(1, 1), step(2, 1, "miss")]), GHOST)).toBe(false);
    expect(beats(run([], []), null)).toBe(false);
  });

  it("guessing at a second a card loses to answering at six", () => {
    const cards = Array.from({ length: 20 }, (_, i) => `${i}`);
    const honest = run(cards.map((_, i) => step(i, 6)), cards);
    // One in four right, and each miss guessed again.
    const first = cards.map((_, i) => step(i, 1, i % 4 ? "miss" : "right"));
    const guess = run([...first, ...first.filter((s) => s.answer === "miss").map((s) => step(s.deal, 1, "miss"))], cards);
    expect(beats(guess, honest)).toBe(false);
  });

  it("a run over other cards isn't a race", () => {
    expect(beats(run([step(0, 1)], ["3"]), GHOST)).toBe(false);
    expect(beats(run([step(0, 1), step(1, 1), step(2, 1)], ["1", "2", "3"]), GHOST)).toBe(false);
  });
});

describe("dealing it again (C19, C20)", () => {
  it("brings the same cards in the same order", () => {
    const decks = [deck("e", "1"), deck("d", "1", "2", "3", "4")];
    expect(replay(GHOST, decks)!.map((e) => `${e.deck.id}/${e.card.id}`)).toEqual(["d/3", "d/1", "d/2"]);
  });

  it("retires the ghost when a card was edited or removed, or its deck is gone", () => {
    const edited = deck("d", "1", "2", "3");
    edited.cards[1].back = "new";
    expect(replay(GHOST, [edited])).toBeNull();
    expect(replay(GHOST, [deck("d", "1", "3")])).toBeNull();
    expect(replay(GHOST, [deck("e", "1", "2", "3")])).toBeNull();
  });
});
