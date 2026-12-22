# 071 Friends, circles and shared decks

**Status:** draft

## What changes for the student

They add friends by QR or a short code, keep a streak together, and cheer with one tap. A block section makes a circle with one goal for the week, and shares decks inside it.

## Direction and references

- The owner, 2026-12-22: "see other people's stats… to keep people going".
- Research, 2026-12-22: competition with cooperation did better than competition alone (Sailer and Homner, 2020). Duolingo says people with a friend streak are 22 % more likely to study that day, a correlation, and that the first invite was the hard part.
- One person moderates this. So there is no typing to each other anywhere.

## Keep

- 070's rules on who sees what.
- Decks belong to the student. A shared deck is a copy.

## Behaviour

### A. Friends

- **C1. Adding.** A QR shown and scanned in the app, or an eight-letter code. The other person accepts. No search by name and no contact upload.
- **C2. The list** shows each friend's streak, study days this week, and whether today counts yet. Never a time of day.
- **C3. Friend streak.** Two friends can keep one, up to five each. A day counts when both have a study day (066 C2). Each person's rest days cover their own miss.
- **C4. Cheers.** Six fixed cheers with LAR's art. One to each friend a day. They arrive as one quiet line in the app, not a push.

### B. Circles

- **C5. A circle** has 3 to 60 people, a name from a filtered list of words plus a section label ("BSIT 2-1"), and an invite code its maker can change. A student can be in three.
- **C6. One goal a week.** The circle picks it: study days added up across everyone. Each person adds at most five, so nobody carries it and nobody can sink it.
- **C7. No ranking inside.** The page shows who has added to the goal, in alphabetical order, and says nothing about who hasn't.
- **C8. When it's met,** everyone who added gets the week's stamp on their island (068).
- **C9. The maker** can remove a person or close the circle. Anyone can leave without a notice going out.

### C. Shared decks

- **C10. Share to a circle.** A confirmed student can share a deck of up to 200 cards, text only. The page reminds them not to share live exam questions.
- **C11. Taking one** makes a copy with fresh memory. Changes by the sharer show as "Updated, get the new cards". Nothing changes by itself.
- **C12. Report** on every shared deck. Two reports in a circle hide it until the owner looks.
- **C13. With no account,** a deck can be exported to a file and sent any other way. The app opens it.

## Copy

- "Show my code", "Scan a friend".
- Friend streak: "You and {nick}: {n} days".
- Circle goal: "{n} of {goal} study days this week".
- Share: "Share cards you made or may share. No live exam questions."

## Data shape

- Server: `friendships(a, b, since)`, `pair_streaks`, `cheers(from, to, kind, day)`, `circles(id, name, code, owner, goal)`, `members`, `decks(id, circle, owner, version, cards)`.
- App: `Deck.source: Option<SharedFrom { id, version }>`.
- Deck file: `.ipdeck`, JSON, size and card count checked before it's read.

## Errors

- A code that doesn't exist, or one's own: says so.
- A full circle: "This circle is full (60)."
- A shared deck that was taken down: the copy stays.

## Motion and Reduce Motion

A cheer plays its LAR frame once. Reduce Motion shows the still.

## Accessibility

The code is always beside the QR. Cheers have words.

## Out of scope

- Messages, comments, feeds, public decks, photos in shared decks.

## Test map

| Criterion | Check |
|---|---|
| C1 to C4 | server tests: accept, block, sixth pair streak, a rest day on one side, second cheer |
| C5 to C9 | server tests: the 61st member, one person's sixth day adds nothing, leaving |
| C10 to C13 | server tests: unconfirmed can't share, 201 cards; core tests on a broken, huge or hostile `.ipdeck` |

## Open questions

None.
