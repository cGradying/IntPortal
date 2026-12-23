# 076 Study times from the timetable

**Status:** draft (the owner asked for specs of the research, 2026-12-23; the rules first, the screens with the redesign)

## What changes for the student

The app offers a time to study on each day, taken from the free hours in their own schedule: "Mon 10:40, after Calculus". One yes sets it. The one reminder a day then comes when they are actually free, not in the middle of a class.

## Direction and references

- The owner, 2026-12-23: "make them addicted to this by studying", and then specs for the rest of that research.
- People who decide when and where they will do something do it more often than people who only decide to do it (d = 0.65 over 94 tests, [Gollwitzer and Sheeran, 2006](https://kops.uni-konstanz.de/entities/publication/2e749bfb-8533-437c-8203-7e788c910c5f)).
- BePresent and Opal ask for a schedule by hand on the first day. IntPortal already has the real one.
- Today the study reminder has one time for all seven days, chosen on a clock with no help.

## Keep

- 066 C17: one reminder at most, only if reminders are on, and it is cancelled the moment the day counts.
- The daily limit and the quiet hours, 22:00 to 07:00 (042).
- A student who already set a time keeps it, on every day, and isn't offered others.
- Gap cards (067 C8) are a card on Today during a gap. They are not a notification, and this doesn't change them.

## Behaviour

- **C1. One time a day of the week.** Each of the seven days has a time or none. The student can pick from 07:00 to 21:30.
- **C2. What it suggests for a day with classes.** The longest gap between two classes that is at least 40 minutes, starting 10 minutes after the first one ends. The earlier gap wins a tie. Online classes count as classes. Vacant ones don't. It goes by the whole term's timetable: a class moved or vacant for one week changes nothing here.
- **C3. What it suggests otherwise.** 19:30. If a class ends after 18:30, an hour after it ends, and never later than 21:30. If that isn't 10 minutes after the class, nothing.
- **C4. It says why.** Each suggestion names what it follows: "after Calculus". The evening one just says the time.
- **C5. Offered once, after studying.** On the results of the first session with a schedule on the phone, and only if the study reminder is off. Not on first launch, when there is nothing to study. Yes sets all seven. "Change" opens the week. "No thanks" is final, and the setting stays in Reminders.
- **C6. It asks for notifications then,** and only if the student said yes.
- **C7. Never in a class.** If the time falls in a class on that date, because one was added or moved, that day's reminder comes 10 minutes after the class ends. If the next class has started by then, 10 minutes after that one. Past 21:30, that day has none.
- **C8. A new schedule.** When the schedule has none of the subjects it had when the times were set, Study shows one line: "New schedule. Same study times?" It offers new ones and keeps the old until the student picks.
- **C9. What the reminder says.** As in 066: "{goal} cards for today? About {n} min." It comes with nothing due too, because practice counts.

## Copy

- Offer: "When will you study?" Under it, the next three: "Mon 10:40, after Calculus". Buttons: "Set these", "Change", "No thanks"
- Setting: "Study times". Each day: a time, or "None"
- New schedule: "New schedule. Same study times?" Buttons: "See new times", "Keep mine"

## Data shape

- `crates/intportal-core/src/study_time.rs` (new, pure):
  - `Week([Option<u16>; 7])`, minutes after midnight, Monday first.
  - `suggest(sessions, marks) -> [Option<Suggestion>; 7]`, `Suggestion { minute, after: Option<String> }` with the subject's code (C2 to C4).
  - `Week::at(date, sessions, marks) -> Option<u16>` for one date (C7).
- The subject codes the times were set from are kept beside them (C8).
- `study::study_reminders` takes the time for each date instead of one minute.
- `ReminderPrefs.study` holds one minute today. It is read as that minute on all seven days.

## Errors

- No schedule yet: nothing is offered, and the setting shows 19:30 for every day.
- Notifications are refused: the times are kept, and the setting says "Notifications are off for IntPortal" with a button to the phone's settings.

## Motion and Reduce Motion

None of its own.

## Accessibility

Each day is one sentence: "Monday, 10:40, after Calculus". Times follow the phone's 12 or 24 hour setting.

## Out of scope

- Reading the phone's calendar. `today::Busy` can already hold it, so it can be added without changing the rules.
- Learning the time from when the student really studies. Wait for enough days in the log.

## Test map

| Criterion | Check |
|---|---|
| C1 to C4, C7 | `cargo test -p intportal-core study_time` |
| C9 | `cargo test -p intportal-core study_reminders`: a time for each day, none on a day without one, and still sent with nothing due |
| C5, C6, C8 | `vitest`, with the screen |
| An older setting | a test that one saved minute reads as seven |

## Open questions

None.
