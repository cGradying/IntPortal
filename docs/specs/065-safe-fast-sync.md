# 065 Safe sync, faster everything

**Status:** building (C1 and C2 in #386, C3 and C6 in #388, C4, C8, C9 and C11 in #391, then C5)

## What changes for the student

A change made while the app is syncing is never undone, and a bad page from the SIS never empties the week. The app opens without signing in again when the data is fresh, answers in a study session land at once, and the phone does less work in the background.

## Direction and references

- The owner, 2026-12-22: "engineer this app to be more efficient".
- A read of the code at 094450e found the faults below. The two sync faults were then reproduced by tests on the old code. Speed costs marked *measured* come from the 17 November web build; the rest are read from the code, so C10 measures first.
- This spec comes before 066 and every online spec: they add writes, and writes on top of a sync that can lose them would lose more.

## Keep

- The sign-in guard: one POST per tap, three tries per 15 minutes per portal, no automatic retry after a rejection.
- Pull to sync always syncs.
- Own classes survive every sync (061 C1).
- The store's speed work from #278. Loading and editing the store are already fast enough.

## Behaviour

### A. Nothing is lost

- **C1. A sync saves only what it fetched.** `refresh` finishes every request first, then takes the store lock, loads, merges and saves with nothing awaited in between. A mark, a Done tick, a colour, a deadline or a class link saved while the sync waits is still there after it.
- **C2. An empty timetable never replaces a full one.** When the SIS answers with no classes and the phone has synced classes, the phone keeps them, on a background sync and on a tap. The sync line says so (Copy). New classes replace the old ones as today. The same holds for the grades page and the past terms.
- **C3. One answer, one save.** Rating a card saves the card and the count in one transaction, and the study event too once 066 adds it.

### B. Less waiting

- **C4. Fresh data opens as is.** A launch within 30 minutes of a good sync does not sync, each portal by its own time. A tap or a pull always does. Loading past terms signs in by itself when there is no session yet.
- **C5. The answer comes first.** The haptic, the sound and the card's motion start on the tap, before the save returns. A save that fails puts the card back, as 055 Errors says. The next card waits for the save.
- **C6. Small replies.** Rating a card returns that card and the stats, not the deck.
- **C7. Today first. Dropped, 2026-12-23.** Loading only Today's code at launch was built and timed. The code at launch fell from 566 KB to about 260 KB, but Today appeared after 270 ms before and 271 ms after (*measured*: browser build in Chrome, processor slowed four times, 12 runs each). Reading and starting the code takes about 12 ms either way, so C10's rule drops it.

### C. Less work

- **C8. Reminders are rebuilt only when they changed.** The app compares the new list with what the phone has queued and what it last set, and sends only the ones that differ. An edit that changes no reminder sends nothing.
- **C9. Still things stay still.** LAR draws at most 30 frames a second while idle, thinking or asleep, and stops when he is off screen, as the campus strip does. His quick moves keep every frame. A 3D view releases its WebGL context when its page closes.
- **C10. Numbers before and after.** `docs/ARCHITECTURE.md` gets a table, on a real iPhone and an Android phone: launch to Today (warm and cold), sync time, tap to haptic at 20, 200 and 1,000 cards, frames drawn in 60 s idle on Today, and native package size. The "before" row is filled in first. A change that doesn't move its number is dropped.
- **C11. No demo in the app.** Native builds don't carry the browser demo's WebAssembly (`static/intportal_web.wasm`, 1.58 MB, *measured* in a local build). The build removes it.

## Copy

- Empty timetable: "The SIS shows no classes right now, so we kept your last schedule."
- Fresh launch: the sync line reads "Synced 12 min ago", as today.

## Data shape

- `src-tauri/src/lib.rs`: `refresh` splits into `fetch(client) -> Fetched` (no store) and `merge(&mut Snapshot, Fetched)` (no network).
- `crates/intportal-core/src/sis/`: `merge` is pure and lives here, so C1 and C2 are core tests.
- `Reviewed { card, stats }` replaces `Reviewed { deck, stats }`.
- `src/lib/reminders.ts` (new, pure): `reminderChanges(want, queued, marks)`. The marks are short hashes in the page's storage, cleared with the student's other keys. No title is kept there.

## Errors

- A sync that fails keeps everything and shows the line it shows today.
- C2's line stays until a sync brings classes.

## Motion and Reduce Motion

No new motion. C5 only moves the start of what exists.

## Accessibility

C2's line is a polite live region.

## Out of scope

- Unloading LAR's model later than the moment the app hides. It is the AI role's, and needs memory numbers from a phone first.
- Sending SIS requests side by side. Nobody has checked that the SIS allows it.

## Test map

| Criterion | Check |
|---|---|
| C1 | shell test with a fake portal that edits a mark, a Done and a deadline while grades are pending; all three survive |
| C2 | core tests on `merge`: empty over full keeps, full over full replaces, empty over empty stays empty, own classes untouched |
| C3 | core test: a failure between the card and the count leaves neither saved |
| C4 | vitest: 29 minutes doesn't sync, 31 does, a pull always does |
| C5, C6 | vitest on `actThenSave` with a slow save, then a failing one; the session itself in the browser build, with `review_card` slowed and failed |
| C7 | dropped |
| C8 | vitest: ten edits that change no reminder make no plugin call |
| C9 | frame counter over 60 s idle, before and after |
| C10 | the table in `docs/ARCHITECTURE.md` |
| C11 | a build with the demo's file planted in `static/` comes out without it |

## Open questions

None.
