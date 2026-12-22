# 067 The exam run

**Status:** building (approved by the owner, 2026-12-22; the rules and data first, the screens with the redesign)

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
- **C4. Today's share.** Cards not yet known, plus cards that will have faded by the date, spread evenly over the days left, the weakest first. What is spread is the answers each card still needs to hold until the exam, not the cards: a new card needs about three, so dividing the cards by the days leaves the rest for the end. What the first look of the day asks for is all it asks that day, however the answers go. Only cards added since can add to it. Cards that went badly are made up from tomorrow. It is added to the daily goal (066 C3). A card answered in a run is a real review, even early: it changes the card's memory and earns XP as a due card, so the ready number moves.
- **C5. Missed days spread out.** The rest is shared again over the days left, with no backlog count.
- **C6. Weak spots.** The five cards missed most, one tap from a session of just those.
- **C7. More than one exam.** Today's share goes to the nearest exam first and never goes over 60 cards a day, the last day included. If it would, the page says what won't fit.
- **C8. The gap.** A free gap of 20 minutes or more between classes offers the run's cards that fit (042).
- **C9. After.** From 6 PM on the exam day, or once it is ticked done, and for a week: "How did it go?" with three faces and an optional score. The score fills the subject's grading sheet if the student says so. The run closes, and its cards go back to their normal schedule.

## Copy

- Row: "Plan for this". Card: "Midterm · COMP 001 · 6 days", "About 62% ready", "14 cards today".
- About the number: "Out of your cards for this exam, about how many you'd remember that day. It only knows your cards, not the whole exam."
- Won't fit: "{n} cards won't fit before the exam. Start with the weak ones."
- After: "How did it go?"

## Data shape

- `crates/intportal-core/src/exam_run.rs` (pure): `ExamRun { deadline, date, decks, asked, after }`, `offers(list, runs, decks, today)`, `plan(runs, snapshot, decks, today) -> Vec<RunToday { days, ready, today, done, wont_fit }>`, `weak(run, decks, events)`, `current(runs, snapshot, mabini)` (the date each exam has now), `to_ask(runs, snapshot, now)`.
- Only the runs are kept, in the encrypted store and in backups, with how many cards each asked for today, and of how many. Everything else is worked out from the cards each time. A screen loads the runs, takes `current`, plans, and saves them back.

How the share was picked, 2026-12-23: a simulation on the app's scheduler, 60 new cards in 14 days, 60 tries each. Every way ended near 97% ready.

| Rule | Cards a day, first to last |
|---|---|
| Everything due, FSRS alone | 60, 17, 3, 58, 8, then a few |
| Cards divided by days | 5, rising to 22 |
| Answers still needed divided by days (used) | 13, then 10 to 12 |

## Errors

- The exam's date moves: the share is worked out again, and the row says the new date.
- The deadline is deleted: the run closes without asking how it went. One the student already answered for keeps its answer and score. An eMabini one that is no longer listed keeps its run, because eMabini drops what has passed.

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
| C1, C2 | `cargo test -p intportal-core exam_run`: with and without a deck, 21 and 22 days |
| C3 to C7 | the same: a known deck and date give known numbers; a missed day; two exams; over 60; an early review raises the ready number |
| C8 | `coach` test |
| C9 | the same, for when it asks; a simulator walk for the rest |

## Open questions

None.
