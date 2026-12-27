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

/** Days until a card comes back, by how it was answered each time it was due: "k" knew it, "m" missed
 *  it. After a miss it is asked again ten minutes later, whatever came before (077 C11). */
const GAPS: Record<string, number> = { k: 3, kk: 11, mk: 1, kkk: 35, kmk: 1, mkk: 2, mmk: 1, kkkk: 101, kkmk: 3, kmkk: 4, mkkk: 6, kmmk: 1, mkmk: 1, mmkk: 2, mmmk: 1 };
export const gap = (answers: string) => (answers.endsWith("m") ? 0 : GAPS[answers]);
