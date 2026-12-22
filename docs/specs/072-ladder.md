# 072 The ladder

**Status:** draft

## What changes for the student

Every week, confirmed students climb a ladder with about 25 others who study as much as they do. There are five tiers and a season that lasts a term.

## Direction and references

- The owner, 2026-12-22: "a ladderized leaderboard", "like a Gizmo competition to keep people going".
- Research, 2026-12-22:
  - Duolingo's former product chief credits leagues with 17 % more learning time ([source](https://lennysnewsletter.com/p/how-duolingo-reignited-user-growth)).
  - One course with a leaderboard and badges ended with lower motivation and exam scores (Hanus and Fox, 2015).
  - Boards of everyone help the top. Small groups of similar people are kinder to the rest.
- So: small groups, matched by effort, a way up that doesn't need beating anyone, and no falling.
- 055 ruled leagues out because the app was offline only. The owner has reversed that. Its "no lives" stays.

## Keep

- 066's XP rule and daily ceiling. The ladder counts XP from cards only, not from goals or quests, and adds no points of its own.
- Friends and circles work with no ladder.

## Behaviour

- **C1. Joining is a choice.** Confirmed profiles only (070 C6, C7). A student can leave in the middle of a week, and nobody is told.
- **C2. The week** runs from Monday 00:00 to Sunday 23:59, Manila time. Events that arrive by Monday 06:00 count for the week they happened in. Later ones, up to seven days, still count toward the second way up (C5).
- **C3. Groups of about 25,** made on Monday from everyone who studied last week, by tier and then by last week's XP. A tier with fewer than ten is joined to the next one down. Someone new, or back after a break, joins a group with room until Wednesday, and after that plays for the second way up.
- **C4. Five tiers:** Tanso, Pilak, Ginto, Perlas, Brilyante.
- **C5. Two ways up.** Finish in the top quarter with at least three study days, or reach five study days and 300 XP. Either one climbs. The last step, Perlas to Brilyante, is by the top quarter only.
- **C6. Nobody falls.** A quiet week keeps the tier.
- **C7. Seasons.** A season is a term, with dates the owner sets on the server. At its end the best tier becomes a trophy on the profile and an item for the student card (069 C12), and everyone starts again from Tanso.
- **C8. The page** shows the group with avatars, rings and XP, updated at the pace in 070 C14, the line for climbing, and the time left. It opens at the student's own row with two people each side, not at the top.
- **C9. Friends board.** The same week, friends only, for confirmed and unconfirmed.
- **C10.** *Removed before approval: the campus board. See Out of scope.*
- **C11. It opens when there are enough people.** Leagues start when 50 confirmed students studied in the same week. Until then the page shows the friends board and how many are in. The owner can set a lower number for a test group.
- **C12. The result** arrives in the app on Monday as one card: where they finished, whether they climbed, and the new week. No push unless they turned it on.
- **C13. Fair play.** The checks are in the threat model. A run that looks wrong is held and left out of the ranking until the owner looks. The student sees "Checking this week's XP", never an accusation. If nobody looks in 48 hours, it counts.
- **C14. Prizes are looks.** No money, no load, no grades, ever.

## Copy

- "The top quarter climbs. So does anyone with 5 study days and 300 XP."
- "Leagues open at 50 students. {n} so far."
- Result: "You finished 4th and climbed to Pilak." / "You finished 15th. Same tier, new week."

## Data shape

- Server: `leagues(id, week, tier)`, `league_members(league, account, xp, held)`, `seasons`, `trophies(account, season, tier)`.
- A scheduled job closes the week on Monday at 06:05 Manila time. Running it twice gives the same result.

## Errors

- Offline: the last board, with its time.
- The job fails: the old week shows as "Counting", and the job runs again.

## Motion and Reduce Motion

Rows slide when ranks change, once, on opening. Climbing builds the new tier's portal frame. Reduce Motion shows the end.

## Accessibility

The board is a list: "4th, jepoy, 1,180 XP, confirmed". Tiers have names, not only colours.

## Out of scope

- One board of everyone, all-time boards, betting XP, paid boosts.
- Campus against campus, for now. A campus is only what the student says it is, so a board of them would be easy to spoil. It comes back when a portal can show the campus.

## Test map

| Criterion | Check |
|---|---|
| C2, C5 to C7, C12 | server tests with a fixed clock: Sunday 23:59, Monday 05:59 and 06:01, both ways up, two study days at the top, a quiet week, late events, the job run twice |
| C3 | a simulated 500 students and a simulated 12: group sizes and XP spread |
| C5 | a simulated term on the app's own scheduler: students adding 10 to 20 cards a week reach 300 XP in most weeks; five cards a day doesn't |
| C11 | 49 and 50 |
| C13 | the forged runs in the threat model; a held run at 47 and 49 hours |
| C8 | simulator walk with 25 sample rows |

## Open questions

1. How the tiers look. Needs a picks round.
