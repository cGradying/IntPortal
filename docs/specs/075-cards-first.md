# 075 Cards first

**Status:** draft (the owner asked for it, 2026-12-23: "write the spec for cards before scrolling"; the rules first, the screens with the redesign)

## What changes for the student

They pick the apps they lose time to. Opening one of them brings up five of their own cards first. Five answers open the app for 15 minutes, and the same five make today a study day. It is off until they turn it on, and there is always a way past it.

## Direction and references

- The owner, 2026-12-23, on apps like BePresent and Opal: "we need to copy their thing but to make them addicted to this by studying".
- What the research pass found, 2026-12-23:
  - Those apps put something between the person and the feed. Limits alone don't raise grades: with a limit of 10 minutes a day on social media, students' grades didn't improve ([Collis and Eggers, 2022](https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0272416)). So here the thing in between is the studying.
  - A pause before the feed works by itself. With one, people gave up 36 % of the openings ([one sec, PNAS, 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC9974409)).
  - Asking a question when the phone is unlocked got about 54 % more questions answered ([2021](https://arxiv.org/pdf/2109.07944)).
- Not taken from them: streaks that can't be repaired, money at stake, a lock with no way out, prizes from partners, hourly alerts, points for time spent in the app.

## Keep

- Every rule in 066: no guilt, no countdown to a loss, no random rewards, no lives, and nothing here is sold.
- Studying is never blocked, and neither is the rest of the phone.
- One reminder a day at most (066 C17). This adds none.
- Nothing about what the student opens leaves the phone.

## Behaviour

### A. Turning it on

- **C1. Off to start.** It is one row in Study. It is offered once, on the results of a session, to a student with at least five cards. "No thanks" is the end of it.
- **C2. The student picks the apps.** On Android, from a list of the apps on the phone, without the phone, messages, clock and settings apps. On an iPhone, in Apple's Shortcuts app (part D).

### B. The five cards

- **C3. Which cards.** Five different ones from all the decks. Cards that are due come first, the longest due first. Then cards not answered yet today, the ones most likely forgotten first. Then any. With fewer than five cards in all, every card.
- **C4. Quiz faces only.** Multiple choice, typing, or true or false, dealt as Quiz deals them. Flashcards are left out, because a student in a hurry can call every card "Good" and spoil the schedule.
- **C5. A wrong answer counts too.** It shows the right one for 3 seconds before the next card, so guessing is slower than knowing.
- **C6. They are ordinary answers.** They go in the study log, move the schedule and earn XP as they would in a session (066 C1, C8). There is no bonus. Five of them make a study day (066 C2).
- **C7. Cards just answered count, wherever they were answered.** Different cards from the last 10 minutes come off the five. So leaving halfway loses nothing, and a student who has just studied isn't asked.

### C. The pass

- **C8. Five different cards within 10 minutes open the chosen apps for 15 minutes,** all of them, from the last answer. The student can change the 15 to 30 or 60. With fewer than five cards in all, every card is enough.
- **C9. Nobody is thrown out.** When the time is up nothing happens in the app they are in. The cards come back the next time they open one. No timer is shown.
- **C10. Two ways on.** After the fifth card: "Open TikTok" and "Five more". Nothing opens by itself.
- **C11. Always a way past.** "Open anyway" can be tapped after 10 seconds and gives the same pass. The app doesn't count these, show them, or say anything about them. "Not now" leaves the feed closed and goes to Today.
- **C12. It opens without asking** when there are no cards, on a break (066 C6), when the setting is off, and when IntPortal can't read its own data. A fault never keeps a student out of an app.
- **C13. A clock set back can't stretch it.** An answer or an "Open anyway" dated later than now gives nothing.

### D. iPhone

- **C14. Through Shortcuts.** IntPortal adds one action, "Cards first". The student makes one automation: when any of the chosen apps is opened, run it. The setup page shows each step as a picture, for the iOS version they have.
- **C15. The setup page knows when it works.** It says "Waiting for the first try" until the action has run once, then "Working".
- **C16. The action stays out of the way.** With a pass, it ends in the background and the app they opened stays in front. Without one, IntPortal comes to the front.
- **C17. Going back.** The action has one choice, the app to go back to: TikTok, Instagram, Facebook, YouTube, X or another. With "another", the button says "You can go back now".
- **C18. iOS 26 or later at first.** Older versions can't both stay in the background and come forward from the same action without asking the student each time. They see that this needs iOS 26.

### E. Android

- **C19. Two permissions, asked one at a time, each with its reason:** usage access, to know which app is in front, and display over other apps, to bring the cards up. Not an accessibility service.
- **C20. It only looks while the screen is on** and only for the chosen apps. It keeps no record of any other app. A quiet notification says it is running, because Android requires one.
- **C21. If the phone stops it,** the row in Study says so and how to let it run.

### F. Speed

- **C22. The first card is up within 2 seconds** of opening the app, from closed, on the owner's phone. It skips the landing and the portal. The app lock (Face ID) still comes first when it is on.

## What was tried

A throwaway pair of apps on the iPhone 18 Pro simulator, iOS 27.0, 2026-12-23:

| Question | Result |
|---|---|
| Does the action show up in Shortcuts from a free Apple account? | Yes. It needs no special permission from Apple |
| One automation for several apps? | Yes |
| Does it ask before it runs? | No. It runs by itself, with "Notify" off |
| Without a pass | IntPortal was in front 0.3 s after the action started |
| With a pass | The action ended in the background, so going back doesn't loop |
| Does opening the app start the automation? | Not on the simulator. It never fired there. This needs a real iPhone |

## Copy

- Row: "Cards first". Under it: "Five cards before the apps you choose."
- Offer: "Answer five cards before TikTok? They count for today." Buttons: "Set it up", "No thanks"
- Top of the cards: "{n} of 5"
- After the fifth: "Open for {n} minutes." and, when it is the day's first, "That's today." Buttons: "Open {app}", "Five more". For another app: "You can go back now."
- Past it: "Open anyway", "Not now"
- iPhone setup: "Waiting for the first try", "Working", "This needs iOS 26 or later."
- Android: "To know when you open {app}.", "To show your cards over it.", "Your phone stopped Cards first. Let IntPortal run in the background."

## Data shape

- `crates/intportal-core/src/cards_first.rs` (new, pure):
  - `CardsFirst { on, minutes, skipped }`. `skipped` is when "Open anyway" was last tapped, in Unix seconds.
  - `pick(decks, events, now) -> Vec<CardRef>` (C3, C7), with `CardRef` from `exam_run.rs`. Empty means open.
  - `open_until(&CardsFirst, decks, events, now) -> i64` (C8, C11, C13). The pass isn't stored. It is worked out from the study log, so there is nothing to get out of step.
- `store.rs`: `CardsFirst` under one key, in `wipe` and the backup.
- iPhone: the app writes one number to its own preferences, the time until which nothing is asked, after every answer and every change to a setting or a break. The action reads only that, so it doesn't have to open the encrypted store. It is Swift in the app target (`src-tauri/gen/apple/Sources`), because Shortcuts finds actions in the app itself, not in a linked library.
- Android: the chosen package names stay in the app's private preferences.

## Errors

- IntPortal is removed: the iPhone automation stays in Shortcuts and does nothing. The setup page says how to delete it.
- The app to go back to isn't installed: the button does nothing, so it changes to "You can go back now."
- A card's save fails: it isn't counted, as in 055.

## Motion and Reduce Motion

Quiz's own, at its calmest: no combo and no heat. Picked in the redesign.

## Accessibility

- "Open anyway" is read out as "Open anyway, ready in {n} seconds" and then "ready", once each.
- With a screen reader or larger text on, the right answer after a miss stays until a tap (C5).

## Out of scope

- Blocking an app outright on an iPhone. It needs a paid Apple account and Apple's approval. Worth another look with 0.8.
- Time limits, and reports of time spent in other apps.
- Computers.

## Test map

| Criterion | Check |
|---|---|
| C3, C7, C8, C11 to C13 | `cargo test -p intportal-core cards_first` |
| C1, C4, C5, C10 | `vitest`, with the screen |
| C6 | a core test: five answers through it give the same log, XP and study day as five in Quiz |
| C9, C16, C17 | on the owner's iPhone, with a screen recording |
| C14, C15, C18 | on the owner's iPhone, set up by someone who hasn't seen it |
| C2, C19 to C21 | on two real Android phones from different makers, with the battery used over a day |
| C22 | timed from a screen recording, five times from closed |

## Open questions

- Does the automation fire on a real iPhone, and how fast? It decides part D.
- Do phones sold here (Xiaomi, realme, OPPO, vivo) keep the Android part running? It decides part E.
