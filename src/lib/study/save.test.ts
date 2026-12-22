import { expect, it } from "vitest";
import { actThenSave } from "./save";

/** A save that answers when the test says so. */
function slow() {
  let ok!: (v: string) => void, fail!: (e: string) => void;
  const save = new Promise<string>((a, b) => ((ok = a), (fail = b)));
  return { save: () => save, ok, fail };
}

it("c5: the answer shows on the tap, while a slow save is still out", async () => {
  const seen: string[] = [];
  const s = slow();
  const done = actThenSave(() => (seen.push("haptic"), () => seen.push("undone")), s.save).then((v) => seen.push(v));
  expect(seen).toEqual(["haptic"]);
  s.ok("saved");
  await done;
  expect(seen).toEqual(["haptic", "saved"]);
});
it("c5: a save that fails puts the card back, and says why", async () => {
  const seen: string[] = [];
  const s = slow();
  const done = actThenSave(() => (seen.push("haptic"), () => seen.push("undone")), s.save).catch((e) => seen.push(e));
  s.fail("disk full");
  await done;
  expect(seen).toEqual(["haptic", "undone", "disk full"]);
});
