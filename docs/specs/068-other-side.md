# 068 The other side: a place that grows as you learn

**Status:** on hold (the owner, 2026-12-22: not sure about it, and no screen work for now)

## What changes for the student

Behind the portal is a small pixel island that is theirs. Each subject is a district. Learning cards raises its buildings, and cards that are due turn its windows down until they're reviewed. At the end of the term the island is kept, and a new one begins.

## Direction and references

- The owner, 2026-12-22: "I want visuals and make this really interactive".
- The app's own story: the portal leads somewhere, and LAR comes from the other side.
- The campus scenes (`src/lib/campus/scenes/`), the landing's tiles (`crates/intportal-tiles`), and the Mac app's study map (`docs/legacy/specs/11-study-upgrades.md`, item 6), where height was mastery.
- `PRODUCT.md` principle 5: nothing that only decorates. Everything on the island is a fact about the student's cards.

## Keep

- The campus scenes and the In session card.
- The portal, its ramps and the dive.
- The pixel sizes and materials in `DESIGN.md`.

## Behaviour

- **C1. One district per subject** this term, plus one for decks with no subject. A subject with no deck is a plot with a sign.
- **C2. Height is mastery.** A district's building rises at 5, 15, 40 and 80 mastered cards (Mastery in `CONTEXT.md`, `study::mastery` in the core).
- **C3. Windows are what's due.** The share of lit windows is the share of the district's cards that aren't due. A review lights them again on return.
- **C4. Buildings never fall.** The highest stage a district reached is kept. A forgotten card dims a window. It doesn't take a floor away.
- **C5. Tap a district** for its name, mastered and due counts, the next exam, and Study.
- **C6. An exam raises a tower** in its district, taller as the day comes near (067).
- **C7. It lives with the day.** The sky follows the real time. LAR walks to the district studied last.
- **C8. What study adds is seen.** Coming back from a session, the island shows only what changed, for two seconds, and a tap skips it.
- **C9. Term's end.** The island is kept as a still with the term's name, and the student can share it as a picture. A new one starts when the new schedule syncs.
- **C10. Looks from levels.** Trees, lamps, a jeepney stop and portal frames come from levels (066 C10), and each one says its level before it's earned.
- **C11. Cheap to run.** At most 30 frames a second, still when hidden, and no more than 200 KB added to the app.

## Copy

- District: "{subject}. {n} mastered, {m} due."
- Empty plot: "Nothing here yet. Add a deck for {subject}."
- Term's end: "Your {term} island is in your album."

## Data shape

- `crates/intportal-core/src/island.rs` (new, pure): `island(decks, sessions, runs, now) -> Vec<District { subject, mastered, due, stage, lit, exam }>`. The highest stage per subject is saved.
- Kept islands are saved as this data, not as pictures.

## Errors

- No decks at all: the island is one plot, LAR and "Make your first deck".

## Motion and Reduce Motion

Buildings rise eased, tile by tile, on return. Reduce Motion shows the island as it is now.

## Accessibility

The island is also a list, in the same order, with the same numbers. Every district is a button of at least 44 pt.

## Out of scope

- Visiting a friend's island. After 071 ships.
- Moving buildings by hand, or a currency.

## Test map

| Criterion | Check |
|---|---|
| C1 to C4, C6 | `cargo test -p intportal-core island` |
| C5, C8, C9 | simulator walk |
| C7, C10 | screenshots at four times of day |
| C11 | frame counter and package size, before and after |

## Open questions

1. How it looks: flat strip like the campus scenes, or isometric tiles. Needs a picks round with a working sketch of each.
2. Where it opens from, until the redesign. The spec assumes a card on Study.
