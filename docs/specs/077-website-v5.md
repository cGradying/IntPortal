# 077 The website, fifth pass: one promise and one button

**Status:** building (the owner asked for it, 2026-12-23; the picks come later, and nothing goes live before them)

## What changes for the student

The home page says one thing at a time. A promise, two phones, one button. Then four things the app does, each with one short line and a big colour panel. Then what it does for their memory, who makes it, and the button again.

## Direction and references

- The owner, 2026-12-23, on BePresent's website: "I want a similar landing page, but keep what we actually need."
- What was taken from it, looked at on 2026-12-23 at 1280 px: the order of the page, two tilted phones beside one promise, a full-width band, four rows that swap sides with a saturated panel and a phone cut off by its edge, one chart, the maker's story, and one button repeated.
- What wasn't, because IntPortal doesn't have it or won't claim it: press quotes, ratings, testimonials, user counts, a white page, a second action colour.
- `DESIGN.md` holds: the void and its dot ground, gold for actions only, Montserrat, Source Sans 3, Pixelify for short labels, stepped corners. The panels are the app's subject colours.

## Keep

- 051 C3: no third party at load. 058: search, offline, share links. 060: the honest install steps and the page's search and link previews.
- The device's own download on the button (051 C8).
- Every fact in "Stays on your phone", and the unofficial line on the first screen.
- Only features that have shipped (`content/features.ts`). Cards first, study times and the student card aren't mentioned.

## Behaviour

- **C1. The first screen** is one promise, one line, the gold button, "Free, beta, and unofficial", and two phones showing real screens. At 390 px wide the button is in view without scrolling.
- **C2. The band.** Four facts in one full-width strip: free, no account, no ads, works with no signal.
- **C3. Four rows.** Free hours, a pasted chat message turned into deadlines, the study game, the grade you need. Each has one heading of six words or fewer, one or two short lines, and a panel in one subject colour. On a wide screen they swap sides. On a phone the panel comes first.
- **C4. The pasted message is real.** The message on the page, given to the app, makes the two deadlines on the page, title for title.
- **C5. One chart.** The chance of still knowing one card over 30 days, answered once against answered again when the app brings it back. It comes from the app's own scheduling formula and says it is an example. It reads by hover, by touch, by keyboard and as a table.
- **C6. The maker's story,** two or three sentences from the About page, with LAR.
- **C7. The same button** on the first screen, after the rows and after the chart, named for the visitor's own device. The header keeps its "Get it".
- **C8. Lighter.** The home page loads no `three`. Its scripts and images on first load are smaller than the page it replaces.
- **C9. Every feature is still one tap away,** through one link to `/features`.

## Copy

- Promise: "Stop asking the group chat."
- Line: "Your classes, grades and deadlines from PUP SIS and eMabini, on your phone."
- Under the button: "Free, in beta, and unofficial. Not made by or affiliated with any school."
- Band: "Free." "No account." "No ads." "Works with no signal."
- Rows:
  - "See your free hours." "The time between classes shows up as time you can use."
  - "Paste the chat. Get the deadlines." "Dates in a message become a list, next to what's due on eMabini."
  - "Study like it's a game." "Right answers in a row multiply your score. Cards come back just before you'd forget them."
  - "Know the grade you need." "Set a target, and see what the rest of the term has to be."
- The message: "Guys, reminders: / COMP 20073 Problem Set 2 due Thursday / GEED 10053 PETA 1 due Nov 20"
- Chart: "Two quick reviews. Still there a month later." Ends: "95% with two reviews", "56% without". Under it: "One example card, worked out with the formula the app uses to decide when to ask you again."

## Data shape

- `site/src/lib/content/memory.ts`: the days the card was answered and its stability after each, copied from `study::review`. A core test holds the same numbers, so a change to the formula fails there first.

## Errors

- No scripts: every section reads, the button goes to the download section, and the chart shows its lines, its ends and its table.

## Motion and Reduce Motion

The phones rise into place once, in 700 ms. The chart draws once when it comes into view. Reduce Motion shows both at rest.

## Accessibility

- One `h1`. Phones have a description of the screen, not of the phone. Panels are decoration and are skipped.
- Text on the band and the panels is at least 4.5 to 1.

## Out of scope

- The inner pages.
- Going live. It needs the owner's word, like every upload.

## Test map

| Criterion | Check |
|---|---|
| C1 to C3, C6, C7 | screenshots at 390 and 1440 px |
| C4, C5 | `cargo test -p intportal-core website`: the message and the numbers |
| C5 | keyboard and touch by hand, and with Reduce Motion on |
| C8 | bytes on first load, before and after, from the built page |
| C9 and Keep | `pnpm test`, `pnpm build`, `node scripts/check-build.mjs` |

## Open questions

What the owner built on today's home page that this one leaves out. Keep, move or drop, one by one:

1. The 3D portal, the dive through it, and LAR's lines beside it.
2. The pinned phone whose screen changes with the story.
3. The list of every feature on the home page.
4. The campus picker. The campus itself stays, behind the download section.
