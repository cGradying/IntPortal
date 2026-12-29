# Specs

No UI work starts without an approved spec. A spec says what the student sees and does, in numbered criteria, before anyone builds it. Issues cite the criteria; tests are named after them; the Head reviews criterion by criterion.

## The flow

1. **Spec.** Copy `TEMPLATE.md` to `NNN-name.md` and fill it in. Status `draft`.
2. **Approval.** The user reads it and approves it in the spec PR. Status `approved`. Nothing is built before this.
3. **Issues.** Each issue cites the criterion ids it delivers (`010-landing C4`, `C7`).
4. **Tests.** Tests carry the criterion id in their name (`c4_frame_builds_from_bottom_centre`). The spec's test map lists which test covers which criterion, or "screenshot" when only the simulator can show it.
5. **Review.** The Head checks the PR against each cited criterion and says which hold. Status `building` while PRs land, `shipped` when every criterion is delivered.

A change that contradicts an approved spec changes the spec first, in the same PR, and the user approves the change.

## Numbering

- `000-099` shared reference (data maps, glossaries).
- `010-019` first-run and sign-in (landing, login, portals).
- `020-029` IntAssis (on-device AI).
- `030-039` Features from the macOS app, wave by wave.
- `040-049` everyday UX: deadlines, trust and speed, the day plan.
- `050-059` the release: finishing the app, the website, the browser demo, desktop, the reel.
- `060-069` own schedule, LAR v3, and the offline study loop.
- `070-079` the optional online layer: profiles, friends, the ladder, races. Also, because the numbers ran on: the website's feedback form (074), cards first (075), study times (076) and the home page (077, 080).
- Later ranges follow the app's areas as they get specs.

Criterion ids are `C1`, `C2`, … within one spec and are never reused or renumbered once approved; a dropped criterion is marked *removed*.

## Index

| Spec | Status | Covers |
|---|---|---|
| [000-sis-data-map](000-sis-data-map.md) | reference | What the app reads from the SIS, and where it lands |
| [010-landing](010-landing.md) | shipped | The tile portal, its states, the carousel, the dive, touch and the peek |
| [011-login](011-login.md) | shipped | The sign-in form, errors and the lockout guard |
| [012-portals](012-portals.md) | shipped | The portal model: SIS now, Mabini next |
| [013-mabini](013-mabini.md) | shipped | eMabini: sign-in, courses, deadlines and grades, the guard, eMabini alone |
| [020-ai](020-ai.md) | shipped | LAR that streams, remembers, cites notes; Ask AI in a note |
| [021-intassis-v2](021-intassis-v2.md) | shipped | Background install with an install screen, Qwen3.5 2B, a tutor that answers from what it knows, checked study cards, a faster first word |
| [030-from-the-mac-app](030-from-the-mac-app.md) | shipped (wave 1) | The Mac app's features mapped to the phone; wave 1: join links, deadlines in the calendar, dated note entries |
| [040-trust-and-speed](040-trust-and-speed.md) | shipped | Honest loading and errors, fixable logins, review all due, consistent taps, week navigation |
| [041-one-deadline-list](041-one-deadline-list.md) | shipped | Syllabus, eMabini and own deadlines in one list: Today, reminders, LAR, calendar; add by typing or photo |
| [042-lar-plans-the-day](042-lar-plans-the-day.md) | shipped | Gap plan on Today, warm-up and after-class nudges, grade risk, Sunday brief, 3-a-day budget |
| [044-pixel-week](044-pixel-week.md) | shipped | Week and Day, tap to open a day, details first, stamps, now-line |
| [045-app-environment](045-app-environment.md) | shipped | One night, gradient ground, Pixel-bridged type, the done run, moving around |
| [046-study-and-notes](046-study-and-notes.md) | shipped | Notes sorted by subject, formatting, templates, photos, note to cards, a Done you can find |
| [047-you-and-themes](047-you-and-themes.md) | shipped | You on one screen, search, new settings, backup, custom themes shared by code and QR |
| [048-lar-chat](048-lar-chat.md) | shipped | LAR's chat, round four: the cube pours into it, the sky header, his real steps as a pixel trace, suggestions that follow the day |
| [049-intro](049-intro.md) | shipped | A talk with LAR before sign-in: your name, campus and what matters, live cards, a look and reminders |
| [050-release-0.4](050-release-0.4.md) | shipped | Finish the app for 0.4: guard hardening, deck mastery and forecast, this week in a syllabus, eMabini fixes, stable release files |
| [051-website](051-website.md) | shipped | The download website: the right file for each device, install help, privacy, questions |
| [052-try-in-browser](052-try-in-browser.md) | shipped | Look around in any browser, on the Rust core compiled to WebAssembly |
| [053-desktop](053-desktop.md) | shipped | Mac, Windows and Linux builds of the same app |
| [054-reel](054-reel.md) | shipped | A new launch reel made from the app, and its page on the site |
| [055-study-game](055-study-game.md) | shipped | The study session plays like a card game: combo, soft clock, LAR, results |
| [056-web-app](056-web-app.md) | draft | Future: the same app in any browser, signed in, with data kept in the browser |
| [057-website-v2](057-website-v2.md) | shipped | The website, second edition: a 3D portal hero with the dive, a feature directory, help, changelog, roadmap and About |
| [058-website-v3](058-website-v3.md) | shipped | The website, third pass: search, share links, offline pages, page transitions, and a home with one phone and a talking LAR |
| [059-portal-art](059-portal-art.md) | shipped | The website's portal, alive: sculptures from the other side when LAR speaks, a breathing vortex, motes, a kawoosh, tiles that lean in |
| [060-website-v4](060-website-v4.md) | shipped | The website, fourth pass: honest install steps, a next step on every page, finished feature pages, lighter on phones |
| [061-own-schedule](061-own-schedule.md) | shipped | Classes without a portal: own schedule mode, adding classes by hand, and reading a photo of a schedule on the phone |
| [062-lar-v3](062-lar-v3.md) | shipped | LAR makes notes from the chat, edits notes with Undo, makes quizzes with wrong answers, and gives long answers with Keep going |
| [063-lar-v3-screens](063-lar-v3-screens.md) | shipped | LAR's note and edit cards in their picked look, Quiz mode from the study faces, the deck's LAR box, streaming words and a header that follows the theme, sharper wrong answers, Keep going that continues |
| [064-lar-calendar](064-lar-calendar.md) | shipped | LAR adds, moves and marks done the student's deadlines, changes a class for one week or every week, and moves or deletes its own reminders, behind a card with Undo |
| [065-safe-fast-sync](065-safe-fast-sync.md) | building | A sync that never undoes a change or empties the week, a faster launch and faster answers, less work in the background |
| [066-study-habit](066-study-habit.md) | building | Practice counts toward the streak, rest days, XP, three quests a day, racing your own best run, a deck as a file, a week in one picture; offline |
| [067-exam-run](067-exam-run.md) | building | An exam becomes a countdown with a plan: how ready you'll be, today's share of cards, weak spots; offline |
| [068-other-side](068-other-side.md) | on hold | A pixel island behind the portal that grows with what the student has learned; offline |
| [069-student-card](069-student-card.md) | building | An IntPortal card to personalize and show, with items bought with Fame earned by studying, and supporter frames from the website |
| [070-online-profile](070-online-profile.md) | draft | An optional online profile tied to the portal account, confirmed by signing in to PUP in the app, with an IntPortal ID |
| [071-friends-circles](071-friends-circles.md) | draft | Friends by QR, friend streaks, cheers, and a weekly goal for a block section |
| [072-ladder](072-ladder.md) | draft | A weekly ladder in groups of 25, five tiers, term seasons, and a friends board |
| [073-live-races](073-live-races.md) | draft | Racing a friend's saved run, and later live rooms for two to eight |
| [074-feedback](074-feedback.md) | building | A feedback form on the website, with no account needed |
| [075-cards-first](075-cards-first.md) | draft | Five of the student's own cards before the apps they choose, then 15 minutes in them; offline |
| [076-study-times](076-study-times.md) | draft | A study time for each day, suggested from the free hours in the student's own timetable |
| [077-website-v5](077-website-v5.md) | building | The home page again: one promise and one button, one phone that tells the story, questions to try, and a first look at the ID card |
| [080-phone-opening](080-phone-opening.md) | building | On the home page the group chat falls apart into pixels, they open a portal in the phone, and the app in it is its own interface |

Decisions behind them: [ADR 0004](../adr/0004-landing-renders-in-rust-wasm-tiles.md), [ADR 0005](../adr/0005-portals-are-first-class.md) and [ADR 0006](../adr/0006-one-repo.md). Proposed, for 070 to 073: [ADR 0007](../adr/0007-optional-online-layer.md) and [ADR 0008](../adr/0008-online-backend.md).

## Reference material

`reference/` holds the visual prototype and the capture guide. Raw SIS and Mabini captures and third-party art stay local in `reference/private/`, which git ignores. See [reference/README.md](reference/README.md).
