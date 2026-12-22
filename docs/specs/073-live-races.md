# 073 Races with friends

**Status:** draft

## What changes for the student

They race a friend's saved run any time, even with no signal once it's downloaded. Later, up to eight people can race live with a room code before class.

## Direction and references

- The owner, 2026-12-22: "like a Gizmo competition".
- The offline ghost race (066 E) comes first. A friend's ghost is the same race with someone else's run, so it works on weak data. Live rooms are part B and wait: they need everyone online at once, and they cost the most to build and to keep safe. They start only if part A gets used.

## Keep

- Quiz mode's faces and the session's look (055, 063).
- 055's soft clock. A slow answer is never a miss.

## Behaviour

### A. A friend's ghost

- **C1. Send a ghost.** After a Quiz run, a confirmed student can "Challenge a friend". It sends the run and the text of its cards, up to 20, to that friend only, and says so. It lasts seven days, then the server deletes it. It can be reported.
- **C2. Race it any time.** Same cards, same order. The sender sees the result when both have signal.

### B. Live rooms, later

- **C3. Live room.** A confirmed student opens a room from a deck of ten or more cards that can be quizzed, and gets a five-letter code and a QR. Two to eight people join.
- **C4. Teams or each alone.** With four or more, the room can play as two teams that share one bar.
- **C5. The race.** Ten questions. Everyone sees the same one. Points for right, and up to half again for speed.
- **C6. The server keeps the answers** until each question closes, and keeps the clock. It allows for each person's delay.
- **C7. Dropping out.** Someone who loses signal can come back to the same room for two minutes. The race doesn't stop for them.
- **C8. The end** shows the podium, each person's best question, the most missed card, and "Again".
- **C9. XP** follows 066: due cards count as due, the rest as practice. Winning adds nothing.
- **C10. Who can join.** Friends and circle members of the person who opened it. Nobody else, even with the code. The host can remove someone, and a blocked pair can't share a room.

## Copy

- "Challenge a friend", "Open a room", "Room {code}", "Waiting for {n} more".
- Dropped: "Lost signal. Coming back…"

## Data shape

- `Ghost` (066) gains `from` and `expires`.
- One Durable Object per room: `lobby`, `question(n)`, `reveal(n)`, `done`. It is deleted an hour after the end.

## Errors

- A room that ended or filled: says so.
- An app too old for the room: "Update IntPortal to join."

## Motion and Reduce Motion

Up to eight bars, eased. Reduce Motion steps them once a question.

## Accessibility

Each reveal is read out: right or wrong, then the student's place. A room can turn the speed bonus off.

## Out of scope

- Strangers matched at random, voice, chat, betting.

## Test map

| Criterion | Check |
|---|---|
| C1, C2 | server and core tests: unconfirmed can't send, 21 cards, an eighth day, a blocked friend; airplane mode after download |
| C3 to C8, C10 | room tests with eight fake players, one slow, one that drops, one that answers early or twice |
| C9 | `server/xp-cases.json` |
| C6 | measured delay from Manila on mobile data, before the design is final |

## Open questions

None.
