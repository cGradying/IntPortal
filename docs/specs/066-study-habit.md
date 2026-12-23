# 066 The study habit: a day that counts, XP, rest days and quests

**Status:** building (approved by the owner, 2026-12-22: "go with fair streak"; the rules and data first, the screens with the redesign)

## What changes for the student

Every kind of studying counts. A student who is caught up keeps the streak by practising, a busy day is covered by a rest day, and the session ends by showing what the day added up to. Three small quests a day come from their real classes and deadlines. They can race their own best run. All of it works with no signal and no account.

## Direction and references

- The owner, 2026-12-22: "make this really interactive and fun to use… give me features you would keep using", with streaks, study time and competition. The competition is in 070 to 073. This spec is the part that works offline, and everything online is built on it.
- What the code does today, read at 094450e: practice never counts as a review, so a student with nothing due can't keep a streak; the results screen never mentions the streak; personal bests are deleted on sign-out; study time is measured and thrown away.
- Research, 2026-12-22:
  - Duolingo reports that separating the streak from the daily goal raised day-14 retention by 3.3 % in its own test ([source](https://blog.duolingo.com/improving-the-streak/)), and that a second automatic freeze raised daily actives by 0.38 %.
  - Broken streaks lower later effort, and a repair softens it (Silverman and Barasch, 2023).
  - Across studies, gamification helps learning a little (g = 0.49, [Sailer and Homner, 2020](https://opus.bibliothek.uni-augsburg.de/opus4/files/109056/109056.pdf)). Practice testing helps more (g about 0.70, Adesope and others, 2017). So points here follow real recall.
- 055 held "no lives or hearts" and still does. Studying is never blocked.

## Keep

- FSRS scheduling. Practice never changes the schedule.
- The session's own score, combo and heat (055). XP is separate, and the session kit stays in the session.
- Only In session and Due sit at the top of Today (the owner, 0.2.1).
- The streak a student already has.

## Behaviour

### A. The study day

- **C1. Every answer is recorded.** Each answered card adds one study event: when, which local day, the deck, the card, the mode, whether it was due, a repeat or practice, the rating, and the time it took. The time stops while the app is hidden and counts at most 60 s a card.
- **C2. What makes a study day.** Five different cards answered, practice included, or everything that was due. A student with fewer than five cards needs all of them.
- **C3. The daily goal is separate.** 5, 10, 20 or 30 cards, 10 to start, changed in Study. Missing the goal never touches the streak.
- **C4. The streak is counted from the days.** It is worked out from the set of study days each time, so a phone clock set back, or a flight west, can't reset it. An answer dated up to two days before the last study day counts for that day. Only a full study day holds answers this way: one stray answer under a fast clock costs nothing. Further back than that, the phone's date is used, so a clock that was wrong once can't lock the streak. A day already counted is never lost.
- **C5. Rest days cover a miss.** A student starts with one rest day, earns one for every seven study days, and holds at most two. A missed day uses one by itself. The week shows it as a rest, not a gap.
- **C6. Breaks.** The student can set a break of up to 30 days (sem break, a sick week), starting today or later. Breaks that touch count as one. The streak sleeps through it and wakes on the next study day.
- **C7. Win it back.** The day after a streak ends (the first day the rest days no longer cover), 20 cards or twice the daily goal, whichever is more, restores it. Once every 30 days.

### B. XP

- **C8. Points follow recall.**

  | Answer | XP |
  |---|---|
  | Due card in Type, Choice or Quiz, right the first time | 10 |
  | Due card in Type, Choice or Quiz, wrong | 4 |
  | Due card in Flashcards, any rating | 6 |
  | A card's very first answer | 2 |
  | Practice card | 2 |
  | The same card again on the same day | 0 |
  | Daily goal met | 20 |
  | A quest done | 10 |

  A flashcard pays the same for every rating, so nobody gains by calling a miss "Good" and spoiling their own schedule. New cards pay little, so adding cards is never the quick way to points.
- **C9. A day has a ceiling.** At most 400 XP a day from cards. Goal and quest XP is counted apart, because the ladder counts cards only (072). Past it the session says so and the cards still count for the schedule.
- **C10. Levels.** Total XP gives a level that never goes down: level n takes 100 × n² XP. A level unlocks looks only, for the student card (069 C12). Each one says what unlocks it before it is earned. Nothing is random, and nothing here is also sold (069 C12).

### C. Quests

- **C11. Three a day.** Picked by rule from what is true that morning: one about cards, one about school (tick a deadline, plan tomorrow, add a note to a class), and one harder. No quest is offered that the student can't finish that day. What was already done that day counts.

  | Slot | Quests, taking turns by day | When none fits |
  |---|---|---|
  | Cards | answer half the goal; answer the cards due, when that is the goal or less | add 5 cards |
  | School | finish a deadline that is overdue or due by tomorrow, but an exam or quiz in class only from its own day; write a note for tomorrow; add to the note of one of today's classes | write something in any note |
  | Harder | with as many cards as the goal: one and a half times the goal right, study 5 minutes (10 with a goal over 10), or meet the goal; answer the cards due, when that is over the goal and 60 or less | make today a study day |

- **C12. They work offline and expire quietly.** At midnight three new ones replace them. An unfinished quest leaves no mark. A quest pays once, and a day never pays for more than three, whatever the phone's clock does. "The cards due" are the ones due when the quest was picked. More can fall due later without undoing it.

### D. Where it shows

- **C13. The results say what the day became.** After the score: cards today against the goal, the streak with its flame, XP earned, and one next step ("Practise misses", or "Done for today").
- **C14. Today has one study card,** in the group below the day list: the streak, the goal's bar and the next quest. A tap starts the session, not the Study page. It can be hidden and moved like the others (047 C6).
- **C15. Study's page** adds minutes and XP to the week it shows, and a 13-week grid of study days.
- **C16. Review all offers every mode.** Flashcards, Type, Choice and Quiz, with the last one used picked first.
- **C17. One reminder at most.** If reminders are on and today isn't a study day yet, one notification at the time the student chose. It is cancelled the moment the day counts.

### E. Race your ghost

- **C18. Your best run is kept.** A finished Quiz run keeps its cards, the face each one was dealt with, the choices, the answers and the times.
- **C19. The ghost runs beside you.** Quiz offers "Race your best". It deals the same cards in the same order, and a second bar shows where the best run was at this moment. Winning replaces the ghost. One clock decides it: the time each card was in front, plus 10 seconds for a miss, so guessing fast doesn't win. Dealing and results take no time off it. Cards that aren't due are answered as practice.
- **C20. Changed decks.** A ghost whose cards were edited or removed is retired, and Quiz says so.

### F. Something to show

- **C21. The week in one picture.** On Sunday, Study offers a card with the week's days, minutes, XP and best subject, sized for a story, saved or shared from the phone. It holds no grade, no real name and no student number unless the student types it in.
- **C22. The term in one picture.** The same for a term when its last grade posts.

### G. Kept safe

- **C24. A deck as a file.** A deck can be exported to a file and sent any way the student likes. The app opens it as a copy with fresh memory. Text only, 500 cards and 1 MB at most. It holds the cards and the deck's name: no subject, no progress, nothing about who made it.
- **C23. Bests, events, XP, rest days and quests live in the encrypted store,** go into backups, and stay on sign-out with the decks. Erase everything removes them.

## Rules for this and every spec after it

- No guilt: LAR never says a streak is dying, and never counts down to a loss.
- No random rewards, no paid boosts, no lives.
- A grade is never turned into points, a rank or a picture.

## Copy

- Study day done: "That's today."
- Rest day used: "Yesterday was a rest day. {n} left."
- Win it back: "Your {n}-day streak ended. {2 × goal} cards today brings it back."
- Quests: "Answer 5 cards", "Answer the 7 cards due", "Add 5 cards", "Finish {deadline}", "Write a note for tomorrow", "Add to your {subject} note", "Write something in your notes", "Meet your goal of 10 cards", "Get 15 right", "Study for 5 minutes", "Make today a study day"
- Ceiling: "That's all the XP for today. The cards still count."
- Reminder: "{goal} cards for today? About {n} min."
- Ghost: "Race your best", "Ahead by {n} s", "Behind by {n} s", "New best run". Retired: "This deck changed, so the old run is gone."
- LAR's streak nudge changes from "keep it alive today" to "{n}-day streak. {m} cards for today."

## Data shape

- `crates/intportal-core/src/study_log.rs` (new, pure): `StudyEvent { id, at, day, utc_offset, deck, card, face, kind, rating, ms }`, where `kind` is new, due or practice, `DayTotal { day, studied, cards, right, ms, xp, goal_met, rest }`, `fold(events) -> Vec<DayTotal>`, `streak(days, rests, breaks, today)`, `xp(event, seen_today)`.
- `store.rs`: tables `study_events` and `study_days`, both added to `wipe`, `restore` and the backup. The answers of the last 90 days that have any are kept; older ones go and their day's total stays. A row that can't be read is skipped. The `id` is 16 random bytes and an insert with a known id does nothing.
- The update marks the old `Stats.streak` days up to `last_day` as studied, whatever their count was, so no streak is lost. A backup made before this spec is read the same way.
- Deck file: `.ipdeck`, JSON, size and card count checked before it's read.
- `crates/intportal-core/src/quests.rs` (pure): `Board { day, quests: [Quest; 3], done }` with `pick(&Facts)` and `check(&Facts)`, `Quest::done(&Facts)` and `Quest::line()`. `Store::quests(&Facts)` keeps today's board and pays. A screen calls it after every answer, tick and saved note, or a quest finished just before midnight goes unpaid. Backups carry what was paid, in the day's total, not the board.
- `src/lib/study/ghost.ts` (new, pure). It replays the saved deal; it doesn't deal again.

## Errors

- An answer whose save fails isn't counted, and the card stays (055 Errors).
- A restored backup's day totals are taken as they are. Only the server works from events alone (070 C19).
- A deck file that is broken, too big or not a deck: "That file isn't an IntPortal deck."

## Motion and Reduce Motion

The results count up as they do today, then the goal bar fills and the flame takes one step. The ghost's bar moves without a trail. Reduce Motion shows every end state at once.

## Accessibility

The study card reads as one sentence: "12-day streak. 6 of 10 cards today. Next quest: finish Number systems." The 13-week grid has a text summary. The ghost's lead is spoken every five cards, not live.

## Out of scope

- Anything that needs a server: 070 to 073.
- An iPhone home-screen widget. It needs a paid Apple account.
- A focus timer. Time with the app open says nothing about studying, so it would earn nothing here.

## Test map

| Criterion | Check |
|---|---|
| C1 to C9 | `cargo test -p intportal-core study_log`: practice-only day counts; one card five times doesn't; clock back a day keeps the streak and fills no gap; a clock set to next year and back recovers; two rest days cover two misses; a third ends it; a break sleeps; win-back once in 30 days; same card twice; the ceiling |
| C10 | a table test: levels never fall, every unlock has a line that names its price |
| C11, C12 | `quests` tests: with no decks, no deadlines or no classes, all three can still be finished |
| C13 to C17 | vitest, then a simulator walk |
| C18 to C20 | `ghost.test.ts`: the same deal replayed, an edited deck retires it |
| C21, C22 | a snapshot of the picture's data: no grade, name or number in it |
| C23 | an update from today's `Stats` with a 60-day streak keeps 60; backup round trip, old and new; a day past 90 days keeps its XP; sign out keeps, erase removes |
| C24 | core tests on a good, broken, huge and hostile `.ipdeck` |

## Open questions

None. What levels unlock moved to 069.
