// The example term on the home page (077 C10, C11): the app's own sample grades, and its formula for
// a target. The core test `website` holds the same numbers, so changing `grades::needed_average`
// fails there first.
export const POSTED = [
  { code: "COMP 20073", units: 3, grade: 1.25 },
  { code: "GEED 10053", units: 3, grade: 1.5 },
  { code: "PATHFIT 2", units: 2, grade: 1 },
];
/** Units of the three subjects with no grade yet. */
export const LEFT = 9;

const units = POSTED.reduce((n, s) => n + s.units, 0);
const weighted = POSTED.reduce((n, s) => n + s.grade * s.units, 0);
const round2 = (x: number) => Math.round(x * 100) / 100;

export const GPA = round2(weighted / units);
/** The average the subjects left have to get for the term to land at `target`. Below 1.00 it can't
 *  be done; from 5.00 up it already is. */
export const needed = (target: number) => round2((target * (units + LEFT) - weighted) / LEFT);
