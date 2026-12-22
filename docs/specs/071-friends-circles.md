# 071 Friends and circles

**Status:** draft

## What changes for the student

They add friends by QR or a short code, keep a streak together, and cheer with one tap. A block section makes a circle with one goal for the week.

## Direction and references

- The owner, 2026-12-22: "see other people's stats… to keep people going".
- Research, 2026-12-22: competition with cooperation did better than competition alone (Sailer and Homner, 2020). Duolingo says people with a friend streak are 22 % more likely to study that day, a correlation, and that the first invite was the hard part.
- One person moderates this. So there is no typing to each other anywhere.

## Keep

- 070's rules on who sees what.
- Decks move between people as files (066 C24). The server never holds one.

## Behaviour

### A. Friends

- **C1. Adding.** A QR shown and scanned in the app, or an eight-letter code. The other person accepts. No search by name and no contact upload.
- **C2. The list** shows each friend's streak and study days this week, at the pace in 070 C14. Never a time of day.
- **C3. Friend streak.** Two friends can keep one, up to five each. A day counts when both have a study day (066 C2). Each person's rest days cover their own miss.
- **C4. Cheers.** Six fixed cheers with LAR's art. One to each friend a day. They arrive as one quiet line in the app, not a push.

### B. Circles

- **C5. A circle** has 3 to 60 people, a name made from two word lists ("Gold Jeepney"), and an invite code its maker can change. A student can label it on their own phone ("BSIT 2-1"); the label never goes up, because it would say their course and section. A student can be in three.
- **C6. One goal a week,** Monday to Sunday, Manila time. The circle picks it: study days added up across everyone. Each person adds at most five, so nobody carries it and nobody can sink it.
- **C7. No ranking inside.** The page shows who has added to the goal, in alphabetical order, and says nothing about who hasn't.
- **C8. When it's met,** everyone who added gets the week's stamp for their student card (069).
- **C9. The maker** can remove a person or close the circle. Anyone can leave without a notice going out.

## Copy

- "Show my code", "Scan a friend".
- Friend streak: "You and {nick}: {n} days".
- Circle goal: "{n} of {goal} study days this week".

## Data shape

- Server: `friendships(a, b, since)`, `pair_streaks`, `cheers(from, to, kind, day)`, `circles(id, name, code, owner, goal)`, `members`. Friend streaks use the study and rest days each phone reports (070 C19), so they are shown and never ranked.
- App: circle labels stay in the phone's store.

## Errors

- A code that doesn't exist, or one's own: says so.
- A full circle: "This circle is full (60)."

## Motion and Reduce Motion

A cheer plays its LAR frame once. Reduce Motion shows the still.

## Accessibility

The code is always beside the QR. Cheers have words.

## Out of scope

- Messages, comments and feeds.
- Decks on the server. One person can't check them all, and a file in the group chat does the same job. Look again after the closed test.

## Test map

| Criterion | Check |
|---|---|
| C1 to C4 | server tests: accept, block, sixth pair streak, a rest day on one side, second cheer |
| C5 to C9 | server tests: the 61st member, one person's sixth day adds nothing, leaving, a blocked pair in one circle; the label is in no request |

## Open questions

None.
