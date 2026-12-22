# 072 The ladder

**Status:** draft

## What changes for the student

Every week, confirmed students climb a ladder with about 25 others who study as much as they do. There are five tiers and a season that lasts a term. Campuses have a board of their own.

## Direction and references

- The owner, 2026-12-22: "a ladderized leaderboard", "like a Gizmo competition to keep people going".
- Research, 2026-12-22:
  - Duolingo's former product chief credits leagues with 17 % more learning time ([source](https://lennysnewsletter.com/p/how-duolingo-reignited-user-growth)).
  - One course with a leaderboard and badges ended with lower motivation and exam scores (Hanus and Fox, 2015).
  - Boards of everyone help the top. Small groups of similar people are kinder to the rest.
- So: small groups, matched by effort, a way up that doesn't need beating anyone, and no falling.
- 055 ruled leagues out because the app was offline only. The owner has reversed that. Its "no lives" stays.

## Keep

- 066's XP rule and daily ceiling. The ladder adds no points of its own.
- Friends and circles work with no ladder.

## Behaviour

- **C1. Joining is a choice.** Confirmed profiles only (070 C6). A student can leave in the middle of a week, and nobody is told.
- **C2. The week** runs from Monday 00:00 to Sunday 23:59, Manila time. Events that arrive by Monday 06:00 count for the week they happened in.
- **C3. Groups of up to 25,** made on a student's first study day of the week from people in the same tier with similar XP last week. Never two friends in one group unless both ask.
- **C4. Five tiers:** Tanso, Pilak, Ginto, Perlas, Brilyante.
- **C5. Two ways up.** Finish in the top seven, or reach five study days and 1,000 XP. Either one climbs.
- **C6. Nobody falls.** A quiet week keeps the tier.
- **C7. Seasons.** A season is a term. At its end the best tier becomes a trophy on the profile and the island, and everyone starts again from Tanso.
- **C8. The page** shows the group with avatars, rings and XP, the line for climbing, and the time left. It opens at the student's own row with two people each side, not at the top.
- **C9. Friends board.** The same week, friends only, for confirmed and unconfirmed.
- **C10. Campus board.** Average XP per student who studied that week, for campuses with at least ten. Averages, so a big campus doesn't win by size. Shown only by students who show their campus.
- **C11. It opens when there are enough people.** Leagues start when 50 confirmed students studied in the same week. Until then the page shows the friends board, the campus board where it qualifies, and how many are in.
- **C12. The result** arrives in the app on Monday as one card: where they finished, whether they climbed, and the new week. No push unless they turned it on.
- **C13. Fair play.** The checks are in the threat model. A run that looks wrong is held and left out of the ranking until the owner looks. The student sees "Checking this week's XP", never an accusation.
- **C14. Prizes are looks.** No money, no load, no grades, ever.

## Copy

- "Top 7 climb. So does anyone with 5 study days and 1,000 XP."
- "Leagues open at 50 students. {n} so far."
- Result: "You finished 4th and climbed to Pilak." / "You finished 15th. Same tier, new week."

## Data shape

- Server: `leagues(id, week, tier)`, `league_members(league, account, xp, held)`, `seasons`, `trophies(account, season, tier)`.
- A scheduled job closes the week on Monday at 06:05 Manila time. Running it twice gives the same result.
- The board's reply is kept for 60 seconds.

## Errors

- Offline: the last board, with its time.
- The job fails: the old week shows as "Counting", and the job runs again.

## Motion and Reduce Motion

Rows slide when ranks change, once, on opening. Climbing builds the new tier's portal frame. Reduce Motion shows the end.

## Accessibility

The board is a list: "4th, jepoy, 1,180 XP, confirmed". Tiers have names, not only colours.

## Out of scope

- One board of everyone, all-time boards, betting XP, paid boosts.

## Test map

| Criterion | Check |
|---|---|
| C2, C5 to C7, C12 | server tests with a fixed clock: Sunday 23:59, Monday 05:59 and 06:01, both ways up, a quiet week, the job run twice |
| C3 | a simulated 500 students: group sizes and XP spread |
| C10, C11 | nine and ten students; 49 and 50 |
| C13 | the forged runs in the threat model |
| C8 | simulator walk with 25 sample rows |

## Open questions

1. How the tiers look. Needs a picks round.
