// Spec 080 C8, C9: where a screen has to be scrolled to, so that what a chapter is about is in view and whole.

/** What can be seen of the phone's screen, in the app's px: from `top` to `bottom`, and how much room there is on
 *  either side of it for what comes out. `mid` is where the eye is, and `deep` how far it is from the glass: what
 *  lifts gets larger from there. */
export type Sight = { top: number; bottom: number; /** Where a bar or the window's edge cuts the screen off. */ floor: number; left: number; right: number; mid: number; deep: number; /** Which way it is turned now, and how far it leans back, in degrees. */ lean: number; tip: number; /** How far the phone is to the right of the eye, in the app's px. */ aside: number };

/** How far off the glass something has to be to look `grow` times as large again. */
export const off = (grow: number, { deep }: Pick<Sight, "deep">) => deep * (1 - 1 / (1 + grow));

/** Scrolls as little as it can to have a piece of the page in view, `grow` larger round its own middle: the first of
 *  `pieces` (tops and bottoms) that fits. When none does, the last one shows its start. */
export function reveal(grow: number, pieces: [number, number][], { top, bottom }: Pick<Sight, "top" | "bottom">) {
  const larger = pieces.map(([a, b]) => [a - ((b - a) * grow) / 2, b + ((b - a) * grow) / 2]);
  const fit = larger.find(([a, b]) => b - a <= bottom - top);
  return Math.max(0, fit ? fit[1] - bottom : larger.at(-1)![0] - top);
}

/** Where a point of the phone is seen, in px from the phone's middle on the page: `x`, `y` and `z` are from its
 *  middle too, before it turns, and the eye is `d` px from the stage's middle. */
export function cast(p: { x: number; y: number; rx: number; ry: number }, d: number, x: number, y: number, z: number) {
  const [a, b] = [p.rx, p.ry].map((v) => (v * Math.PI) / 180);
  const [x1, z1] = [x * Math.cos(b) + z * Math.sin(b), z * Math.cos(b) - x * Math.sin(b)];
  const [y2, z2] = [y * Math.cos(a) - z1 * Math.sin(a), y * Math.sin(a) + z1 * Math.cos(a)];
  const w = 1 - z2 / d;
  return [(p.x + x1) / w - p.x, (p.y + y2) / w - p.y];
}
