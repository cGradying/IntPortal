// What the phone already holds against what it should hold (065 C8). The marks are short hashes, so no
// class or deadline title sits in the page's storage.
import type { Reminder } from "./api";

/** Reminder id to the mark of what was set under it. */
export type Marks = Record<number, string>;

export function reminderMark(r: Reminder, utcOffset: number): string {
  let h = 0x811c9dc5;
  for (const c of JSON.stringify([r.date, r.minute, r.title, r.body, r.open, utcOffset])) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193);
  return (h >>> 0).toString(36);
}

export function parseMarks(raw: string | null): Marks {
  try {
    return JSON.parse(raw ?? "{}") ?? {};
  } catch {
    return {};
  }
}

/** `queued` are the ids the phone has pending. Anything there that isn't wanted, or changed, goes. */
export function reminderChanges(want: Reminder[], queued: number[], marks: Marks, utcOffset: number): { cancel: number[]; add: Reminder[]; kept: Marks } {
  const there = new Set(queued);
  const kept: Marks = {};
  const add: Reminder[] = [];
  for (const r of want) {
    const mark = reminderMark(r, utcOffset);
    if (there.has(r.id) && marks[r.id] === mark) kept[r.id] = mark;
    else add.push(r);
  }
  return { cancel: queued.filter((id) => !(id in kept)), add, kept };
}
