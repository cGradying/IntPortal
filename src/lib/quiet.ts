// One switch for everything that draws on its own (#189). While the app is hidden, or LAR's window
// covers the screen, nothing behind it should spend a frame: on a 4 GB phone those frames starved
// the model while it loaded. The CSS half is in app.css, keyed on the same two attributes.

/** Whether something should hold still: the app is hidden, or it sits in the shell behind LAR's window. */
export const holdsStill = (s: { hidden: boolean; covered: boolean; inShell: boolean }) => s.hidden || (s.covered && s.inShell);

const CHANGE = "quietchange";

/** LAR's window opened over the shell, or closed. */
export function setCovered(on: boolean) {
  document.documentElement.toggleAttribute("data-behind", on);
  dispatchEvent(new Event(CHANGE));
}

/**
 * Calls `frame` every animation frame while it can be seen, and stops asking for frames while it
 * can't: the app is hidden, LAR's window covers it, or `where`, the element that draws, is scrolled
 * out of view. One inside LAR's own window keeps going. `every` is the least time between two
 * frames in ms, asked each time. Returns the stop function.
 */
export function animate(frame: (now: number) => void, where?: () => Element | null | undefined, every: () => number = () => 0): () => void {
  let raf = 0;
  let seen = true;
  let last = -Infinity;
  const still = () => !seen || holdsStill({ hidden: document.hidden, covered: document.documentElement.hasAttribute("data-behind"), inShell: !!where?.()?.closest(".shell") });
  const tick = (now: number) => {
    raf = 0;
    if (still()) return;
    // A frame can land a hair early; without the slack a 33 ms rate would slip to 50.
    if (now - last >= every() - 4) {
      last = now;
      frame(now);
    }
    raf = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (!raf && !still()) raf = requestAnimationFrame(tick);
  };
  document.addEventListener("visibilitychange", wake);
  addEventListener(CHANGE, wake);
  const el = where?.();
  const io = el && typeof IntersectionObserver === "function" ? new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; wake(); }) : null;
  if (el) io?.observe(el);
  wake();
  return () => {
    cancelAnimationFrame(raf);
    io?.disconnect();
    document.removeEventListener("visibilitychange", wake);
    removeEventListener(CHANGE, wake);
  };
}
