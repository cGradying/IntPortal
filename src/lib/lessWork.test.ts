// Spec 065 C4 and C8 through the app's own state, with a phone that remembers what it was told.
import { beforeEach, expect, it, vi } from "vitest";

const calls: string[] = [];
let queue = new Map<number, string>();
const backend: Record<string, (a: any) => unknown> = {
  "plugin:notification|notify": ({ options }) => void queue.set(options.id, options.title),
};
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(async (cmd: string, args?: any) => {
    calls.push(cmd);
    if (!backend[cmd]) throw new Error(`no handler for ${cmd}`);
    return backend[cmd](args);
  }),
}));
vi.mock("@tauri-apps/plugin-notification", () => ({
  Schedule: { at: (d: Date) => ({ at: d }) },
  cancel: vi.fn(async (ids: number[]) => ids.forEach((id) => queue.delete(id))),
  isPermissionGranted: vi.fn(async () => true),
  onAction: vi.fn(),
  pending: vi.fn(async () => [...queue.keys()].map((id) => ({ id }))),
  requestPermission: vi.fn(),
}));
const kept = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });

const { app, scheduleReminders, syncIfStale, syncNow } = await import("./state.svelte");
const sent = () => calls.filter((c) => c === "plugin:notification|notify").length;
const list = (...titles: string[]) => titles.map((title, i) => ({ id: i + 1, date: "2099-01-01", minute: 450, title, body: "", open: null }));

beforeEach(() => {
  calls.length = 0;
  queue = new Map();
  kept.clear();
  app.snapshot = { sessions: [], last_synced: String(Date.now() / 1000 - 60) } as any;
  backend.reminders = () => list("COMP 001", "MATH 101");
});

it("c8: ten edits that move no reminder send nothing to the phone", async () => {
  await scheduleReminders();
  expect([sent(), app.queued.count]).toEqual([2, 2]);
  for (let i = 0; i < 10; i++) await scheduleReminders();
  expect([sent(), app.queued.count]).toEqual([2, 2]);
  backend.reminders = () => list("COMP 001", "PHYS 101");
  await scheduleReminders();
  expect([sent(), [...queue.values()]]).toEqual([3, ["COMP 001", "PHYS 101"]]);
});
it("c8: turning reminders off clears the phone, and on again fills it", async () => {
  await scheduleReminders();
  backend.reminders = () => [];
  await scheduleReminders();
  expect(queue.size).toBe(0);
  backend.reminders = () => list("COMP 001", "MATH 101");
  await scheduleReminders();
  expect(queue.size).toBe(2);
});
it("c4: a launch with fresh data doesn't sync; a tap always does", () => {
  app.sisConnected = true;
  app.sync = "idle";
  syncIfStale();
  expect(calls).not.toContain("sync");
  syncNow();
  expect(calls).toContain("sync");
});
it("c4: a launch with old data, or none, syncs", () => {
  for (const last_synced of [String(Date.now() / 1000 - 31 * 60), null]) {
    calls.length = 0;
    app.sync = "idle";
    app.snapshot = { sessions: [], last_synced } as any;
    syncIfStale();
    expect(calls).toContain("sync");
  }
});
