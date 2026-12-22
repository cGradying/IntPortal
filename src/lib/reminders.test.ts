import { expect, it } from "vitest";
import type { Reminder } from "./api";
import { parseMarks, reminderChanges, reminderMark } from "./reminders";

const r = (id: number, minute = 450, title = "COMP 001"): Reminder => ({ id, date: "2026-12-23", minute, title, body: "in 10 minutes", open: null });
const marks = (...rs: Reminder[]) => Object.fromEntries(rs.map((x) => [x.id, reminderMark(x, 480)]));

it("c8: a list the phone already holds sends nothing", () => {
  const want = [r(1), r(2)];
  expect(reminderChanges(want, [1, 2], marks(...want), 480)).toMatchObject({ cancel: [], add: [] });
});
it("c8: only what moved, came or went is touched", () => {
  const before = [r(1), r(2), r(3)];
  const plan = reminderChanges([r(1), r(2, 500), r(4)], [1, 2, 3], marks(...before), 480);
  expect(plan.cancel).toEqual([2, 3]);
  expect(plan.add.map((x) => x.id)).toEqual([2, 4]);
  expect(Object.keys(plan.kept)).toEqual(["1"]);
});
it("c8: one the phone lost is set again, whatever we remember", () => {
  expect(reminderChanges([r(1)], [], marks(r(1)), 480).add).toHaveLength(1);
});
it("c8: one we don't remember setting, or set in another time zone, is set again", () => {
  expect(reminderChanges([r(1)], [1], {}, 480)).toMatchObject({ cancel: [1], add: [{ id: 1 }] });
  expect(reminderChanges([r(1)], [1], marks(r(1)), 540).add).toHaveLength(1);
});
it("keeps no titles, and reads junk as nothing", () => {
  expect(JSON.stringify(marks(r(1)))).not.toContain("COMP");
  expect([parseMarks(null), parseMarks("{oops"), parseMarks("null")]).toEqual([{}, {}, {}]);
});
