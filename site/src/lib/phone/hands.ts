// Spec 080 C8: what a chapter does to its screen. A screen and the parts that are off it (Lift.svelte) are one
// screen: its numbers, its rows and where they lie are written to both, and a part is in one of them at a time,
// so it leaves from exactly where the app has it and comes back to the same place.
import { off, type Sight } from "../story/view";
import { CEILING, SCREENS, type ScreenId } from "./screens";

export function hands(screen: ScreenId) {
  const parts = SCREENS[screen];
  /** What is small enough to be there or not; a card may be half in sight. */
  const rows = parts.filter((p) => !p.fixed && !p.spare && p.h < 140);
  const found = new Map<string, HTMLElement[]>();
  const was = new Map<string, string>();
  const all = (q: string) => {
    let els = found.get(q);
    if (!els?.length || !els[0].isConnected) found.set(q, (els = [...document.querySelectorAll<HTMLElement>(`.story [data-screen=${screen}] ${q}`)]));
    return els;
  };
  /** Runs only when there is something new to write. */
  const once = (q: string, id: string, value: string, how: (el: HTMLElement) => void) => {
    const els = all(q);
    if (!els.length || was.get(id) === value) return;
    was.set(id, value);
    els.forEach(how);
  };
  const say = (key: string, text: string) => once(`[data-k=${key}]`, key, text, (el) => (el.textContent = text));
  return {
    /** The words of a piece that changes (`data-k` in the recording). */
    say,
    /** The same for what is not only words. */
    draw: (key: string, value: string, how: (el: HTMLElement) => void) => once(`[data-k=${key}]`, key, value, how),
    /** A style of a piece that changes. */
    dress: (key: string, name: string, value: string) => once(`[data-k=${key}]`, `${key} ${name}`, value, (el) => el.style.setProperty(name, value)),
    /** The same for a whole part, wherever it is. */
    set: (part: string, name: string, value: string) => once(`:is([data-part=${part}], [data-lift=${part}])`, `${part} ${name}`, value, (el) => el.style.setProperty(name, value)),
    /** How far a part is off the screen: at 0 it is on it, at 1 it looks `grow` times as large again, round its own
     *  middle. `on`: what lies on it and goes with it. `gone`: it is on neither. */
    lift(part: string, e: number, { grow, y, sight, on = [], gone = false, hold }: { grow: number; y: number; sight: Sight; on?: string[]; gone?: boolean; /** Where it stands instead, in px down. */ hold?: number }) {
      const p = parts.find((p) => p.id === part)!;
      hold ??= hang(p.y + p.h / 2 - y, grow * e, sight);
      const value = `--e:${e.toFixed(4)};--z:${off(grow * e, sight).toFixed(2)};--hold:${hold.toFixed(2)}`;
      once(`[data-lift=${part}]`, `${part} e`, value, (el) => value.split(";").forEach((v) => el.style.setProperty(...(v.split(":") as [string, string]))));
      const up = e > 0.0005;
      for (const id of [part, ...on]) {
        once(`[data-lift=${id}]`, `${id} up`, `${up && !gone}`, (el) => (el.style.visibility = up && !gone ? "visible" : "hidden"));
        once(`[data-part=${id}]`, `${id} down`, `${!up && !gone}`, (el) => (el.style.visibility = up || gone ? "hidden" : "visible"));
      }
    },
    /** The bars never cut through a word: a row comes in once its last one clears the bar at the bottom, and goes as
     *  its first one reaches the top. `down`: how much lower it is than in the recording. */
    tidy(y: number, sight: Sight, down: (id: string) => number = () => 0) {
      for (const p of rows) {
        const top = p.y + down(p.id) - y;
        const seen = Math.min(1, Math.max(0, (sight.bottom + 8 - top - (p.ink ?? p.h)) / 8 + 0.6)) * Math.min(1, Math.max(0, (top + Math.min(p.h, 24) - CEILING) / 16));
        once(`[data-part=${p.id}]`, `${p.id} seen`, seen.toFixed(2), (el) => el.style.setProperty("--seen", seen.toFixed(2)));
      }
    },
  };
}

/** How much lower a thing has to be, for what is `at` px down the screen to stay there as it gets `grow` larger. */
export const hang = (at: number, grow: number, { mid }: Pick<Sight, "mid">) => (mid - at) * (1 - 1 / (1 + grow));

/** 0 to 1 with a small overshoot, the way a thing that is let go settles. */
export const spring = (x: number) => {
  const k = Math.min(1, Math.max(0, x)) - 1;
  return 1 + 2.1 * k * k * k + 1.1 * k * k;
};
