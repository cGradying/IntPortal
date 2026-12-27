// Spec 077 C12: what stands on the sample cards. Four made-up students, and what a day of studying does to a card, by the
// app's own rules for levels and marks (crates/intportal-core/src/{study_log,card}.rs). No grades, as on the real one.
export const KINDS = ["Paper", "Metal", "Clear", "Foil"] as const;

export type Sample = { name: string; from: string; id: string; streak: number; xp: number; right: number; runs: number; day: { xp: number; right: number } };
/** One for each kind of card. All of them are a day or two away from something. */
export const SAMPLES: Sample[] = [
  { name: "Bea", from: "College, first year", id: "2026-014", streak: 5, xp: 2180, right: 96, runs: 0, day: { xp: 190, right: 12 } },
  { name: "Migs", from: "Senior high, Grade 12", id: "2025-293", streak: 28, xp: 9700, right: 480, runs: 1, day: { xp: 190, right: 12 } },
  { name: "Kat", from: "Board exam review", id: "2024-107", streak: 98, xp: 39500, right: 1985, runs: 3, day: { xp: 260, right: 14 } },
  { name: "Jo", from: "High school, Grade 9", id: "2026-058", streak: 12, xp: 3420, right: 240, runs: 0, day: { xp: 110, right: 9 } },
];

const MARKS: [keyof Pick<Sample, "streak" | "right" | "runs"> | "level", number[]][] = [
  ["streak", [7, 30, 100]],
  ["right", [100, 500, 2000]],
  ["runs", [1, 3, 10]],
  ["level", [5, 10, 20]],
];
export const BADGES = 12;

/** What the card says after so many more days of studying. `next`: how far it is to the next level, 0 to 1. */
export function after(s: Sample, days: number) {
  const now = { streak: s.streak + days, right: s.right + s.day.right * days, runs: s.runs };
  const xp = s.xp + s.day.xp * days;
  const level = Math.floor(Math.sqrt(xp / 100));
  const from = level * level * 100;
  const badges = MARKS.reduce((n, [of, at]) => n + at.filter((v) => (of === "level" ? level : now[of]) >= v).length, 0);
  return { streak: now.streak, level, next: (xp - from) / ((2 * level + 1) * 100), badges };
}
