// Spec 077 C1 and C19: the first screen's title. The headline stands over three ruled rows: what is asked, what the group
// chat says, and the phone as the last column. It stands twice, once on the stage and once behind the glass, at the same
// place, so the phone is a window onto it as it is onto the chat.
import { CHAT } from "../chat";
import type { Box } from "./wall";

const rows = [
  { ask: "What time is class?", guess: "1 or 2 ata??", seen: "Seen by 41", is: "1PM", fact: "MATH 20013" },
  { ask: "When is it due?", guess: "next week pa ba", seen: "Seen by 38", is: "Thu", fact: "Problem Set 2" },
  { ask: "What did I get?", guess: "sana pasado", seen: "Seen by 44", is: "1.28", fact: "This term" },
];
/** An answer and what it is about are one of the chat's, with its colour and the part of the app's first screen it is from. */
export const ROWS = rows.map((r) => {
  const { colour, at } = CHAT.find((c) => [c.a, c.more].includes(r.is) && [c.a, c.more].some((t) => t.toLowerCase() === r.fact.toLowerCase()))!;
  return { ...r, colour, at };
});
/** When each answer sets off into the app and lands there, in shares of the first screen's scroll: before the page has taken it out of the glass,
 *  and the lowest first. The first one goes the furthest, past where the others land, so they have to be gone by then. */
export const LEAVES: [number, number][] = [[0.028, 0.21], [0.01, 0.15], [0.004, 0.13]];

export function twins(title: HTMLElement, wall: HTMLElement, sheet: HTMLElement) {
  let both: HTMLElement[] = [];
  const clear = () => {
    for (const t of both) t.remove();
    title.classList.remove("there");
  };
  return {
    /** Puts it on the stage and behind the glass, at `box`. `rest`: the middle of the phone at rest, `glass`: how wide its glass is, in px. */
    place([x, y, w]: Box, rest: number, glass: number, wide: boolean) {
      clear();
      both = [wall, sheet].map((home) => {
        const t = title.cloneNode(true) as HTMLElement;
        for (const e of t.querySelectorAll("[id]")) e.removeAttribute("id");
        t.classList.add("twin");
        // What the page's own goes by isn't here.
        const size = (e: Element) => getComputedStyle(e).fontSize;
        Object.assign(t.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${title.offsetHeight}px`, fontSize: size(title) });
        t.style.setProperty("--head", size(title.querySelector("h1")!));
        t.style.setProperty("--rest", `${(rest - x).toFixed(1)}px`);
        home.append(t);
        return t;
      });
      const widest = Math.max(1, ...this.answers().map((e) => e.offsetWidth));
      both[1].style.setProperty("--k", `${Math.min(wide ? 1 : 1.9, (glass * 0.92) / widest).toFixed(3)}`);
      // The page's own is for those who can't see this, and until this is here.
      title.classList.add("there");
    },
    /** The answers behind the glass. */
    answers: () => [...(both[1]?.querySelectorAll<HTMLElement>(".ans") ?? [])],
    /** The guesses on the stage. */
    guesses: () => [...(both[0]?.querySelectorAll<HTMLElement>(".guess") ?? [])],
    clear,
  };
}
