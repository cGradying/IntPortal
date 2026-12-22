# 067 The exam run

**Status:** approved (the owner, 2026-12-22; the rules and data first, the screens with the redesign)

## What changes for the student

An exam on the Due list becomes a countdown with a plan. The app says how ready they are likely to be on the day, spreads the cards over the days left, and puts today's share into the daily goal. After the exam it asks how it went.

## Direction and references

- The owner, 2026-12-22: "give me features I would keep using and need".
- The old Mac app's exam countdown (`docs/legacy/specs/11-study-upgrades.md`, item 2), never ported.
- It uses what the app already knows: exam and quiz deadlines (041), decks per subject, and each card's memory (FSRS).

## Keep

- FSRS decides when a card is due. A run brings cards forward; it never delays one.
- The Due list and its Done flow.

## Behaviour

- **C1. It offers, once.** When an exam or quiz is within 21 days and the subject has a deck, its Due row shows "Plan for this". No deck: it offers to make one from the subject's notes, a PDF or by hand.
- **C2. What the run covers.** The student ticks the decks. The subject's decks start ticked.
- **C3. Ready on the day.** One number: the share of the cards the student should still remember on the exam date, from FSRS. The page says what it is and that it is an estimate. A deck with fewer than ten cards shows no number.
- **C4. Today's share.** Cards not yet known, plus cards that will have faded by the date, spread evenly over the days left, leaving the last day for the weakest cards. It is added to the daily goal (066 C3). A card answered in a run is a real review, even early: it changes the card's memory and earns XP as a due card, so the ready number moves.
- **C5. Missed days spread out.** The rest is shared again over the days left, with no backlog count.
- **C6. Weak spots.** The five cards missed most, one tap from a session of just those.
- **C7. More than one exam.** Today's share goes to the nearest exam first and never goes over 60 cards a day, the last day included. If it would, the page says what won't fit.
- **C8. The gap.** A free gap of 20 minutes or more between classes offers the run's cards that fit (042).
- **C9. After.** The evening after the exam: "How did it go?" with three faces and an optional score. The score fills the subject's grading sheet if the student says so. The run closes, and its cards go back to their normal schedule.

## Copy

- Row: "Plan for this". Card: "Midterm · COMP 001 · 6 days", "About 62% ready", "14 cards today".
- About the number: "Out of your cards for this exam, about how many you'd remember that day. It only knows your cards, not the whole exam."
- Won't fit: "{n} cards won't fit before the exam. Start with the weak ones."
- After: "How did it go?"

## Data shape

- `crates/intportal-core/src/exam_run.rs` (new, pure): `ExamRun { deadline_id, date, decks }`, `ready(cards, date) -> Option<f64>`, `share(cards, today, date) -> Vec<CardId>`, `weak(events) -> Vec<CardId>`.
- Runs live in the encrypted store and in backups.

## Errors

- The exam's date moves: the share is worked out again, and the row says the new date.
- The deadline is deleted: the run closes without asking how it went.

## Motion and Reduce Motion

The ready number counts to its new value after a session. Reduce Motion sets it.

## Accessibility

The card reads as one sentence. The three faces have words.

## Out of scope

- Predicting a grade.
- Sharing a run with friends.

## Test map

| Criterion | Check |
|---|---|
| C1, C2 | vitest: with and without a deck, 21 and 22 days |
| C3 to C7 | `cargo test -p intportal-core exam_run`: a known deck and date give known numbers; a missed day; two exams; over 60; an early review raises the ready number |
| C8 | `coach` test |
| C9 | simulator walk |

## Open questions

None.
