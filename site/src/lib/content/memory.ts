// One example card over a month (077 C5): learned on day 0, then answered right on the days the app
// brings it back. The stabilities come from `study::review`; the core test `website` holds the same
// numbers, so changing the formula there fails first.
export const DAYS = 30;
export const REVIEWS = [
  { day: 0, stability: 3.173 },
  { day: 3, stability: 10.739 },
  { day: 14, stability: 34.578 },
];

/** The chance the student still knows the card `days` after an answer. */
const known = (days: number, stability: number) => (1 + ((19 / 81) * days) / stability) ** -0.5;

export const once = (day: number) => known(day, REVIEWS[0].stability);
export function reviewed(day: number) {
  const last = REVIEWS.findLast((r) => r.day <= day)!;
  return known(day - last.day, last.stability);
}
export const percent = (chance: number) => `${Math.round(chance * 100)}%`;
