// Spec 077 C11: the hand that shows an answer once. It goes to each control, presses it or drags it,
// and goes away. The visitor's own touch stops it (AskDemo).

/** A control to press, or a slider to drag to a value, and how long to look at what it did. */
export type Step = { on: string; to?: number; set?: (value: number) => void; look?: number };

/** `#` is the outline, `o` the hand, `m` its cuff. Its fingertip is at TIP. */
export const HAND = [
  "...##.......",
  "..#oo#......",
  "..#oo#......",
  "..#oo#......",
  "..#oo###....",
  "..#oo#oo##..",
  ".##oo#oo#o#.",
  "#o#oooooooo#",
  "#oooooooooo#",
  ".#ooooooooo#",
  "..#oooooooo#",
  "..#ooooooo#.",
  "...#oooooo#.",
  "...#mmmmmm#.",
  "...########.",
];
const TIP = { x: 12, y: 3 };

const smooth = (k: number) => k * k * (3 - 2 * k);

function sleep(ms: number, stop: AbortSignal) {
  return new Promise<void>((ok, no) => {
    const t = setTimeout(ok, ms);
    stop.addEventListener("abort", () => (clearTimeout(t), no(stop.reason)), { once: true });
  });
}

/** Plays the steps inside `room`. Rejects the moment `stop` is called, with the hand left where it is. */
export async function play(room: HTMLElement, hand: HTMLElement, steps: Step[], stop: AbortSignal) {
  let at = { x: room.clientWidth * 0.72, y: room.clientHeight + 12 };
  const place = (p: { x: number; y: number }) => `translate(${Math.round(p.x - TIP.x)}px, ${Math.round(p.y - TIP.y)}px)`;
  const go = async (to: { x: number; y: number }) => {
    const ms = 300 + Math.hypot(to.x - at.x, to.y - at.y) * 0.9;
    const trip = hand.animate([{ transform: place(at) }, { transform: place(to) }], { duration: ms, easing: "cubic-bezier(0.45, 0, 0.15, 1)", fill: "forwards" });
    at = to;
    await sleep(ms, stop);
    hand.style.transform = place(to);
    trip.cancel();
  };
  for (const s of steps) {
    const el = room.querySelector<HTMLElement>(s.on)!;
    const box = room.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (s.set) {
      const { min, max, valueAsNumber: from } = el as HTMLInputElement;
      const thumb = parseFloat(getComputedStyle(el).getPropertyValue("--thumb"));
      const y = r.top - box.top + r.height * 0.55;
      const x = (v: number) => r.left - box.left + thumb / 2 + ((v - +min) / (+max - +min)) * (r.width - thumb);
      await go({ x: x(from), y });
      hand.classList.add("down");
      await sleep(180, stop);
      await new Promise<void>((ok, no) => {
        const start = performance.now();
        const tick = (now: number) => {
          if (stop.aborted) return no(stop.reason);
          const k = Math.min(1, Math.max(0, (now - start) / 1500));
          const v = from + (s.to! - from) * smooth(k);
          s.set!(v);
          at = { x: x(v), y };
          hand.style.transform = place(at);
          if (k < 1) requestAnimationFrame(tick);
          else ok();
        };
        requestAnimationFrame(tick);
      });
    } else {
      await go({ x: r.left - box.left + r.width * 0.55, y: r.top - box.top + r.height * 0.68 });
      hand.classList.add("down");
      await sleep(130, stop);
      el.click();
    }
    await sleep(160, stop);
    hand.classList.remove("down");
    await sleep(s.look ?? 700, stop);
  }
}
