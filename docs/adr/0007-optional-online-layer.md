# 0007 An optional online layer; the phone stays the source of truth

**Status:** proposed, 2026-12-22. Amends [ADR 0002](0002-device-only-data.md) when accepted.

## Context

[ADR 0002](0002-device-only-data.md) keeps all student data on the phone and says a backend arrives only with a paid cloud tier. The owner now wants students to see each other: profiles with confirmed and unconfirmed accounts, streaks and study time, friends, a ladder and races. None of that can work on one phone alone.

ADR 0002 gave three reasons: PUP's terms, the privacy duties that come with grades on a server, and cost. Cost is no longer one: the stack in [ADR 0008](0008-online-backend.md) is free up to about 3,300 students a day by estimate. The other two still stand, and they shape what follows.

## Decision

1. **Online is a switch, off by default.** With it off, the app makes no request to IntPortal's server. Every feature that existed before it works the same.
2. **The phone is the source of truth.** Study events are written on the phone first and uploaded when there is signal. Nothing waits for the server.
3. **A short list goes up.** A nickname, a preset avatar, the campus if the student shows it, and study events with hashed deck and card ids.
4. **These never go up:** the portal password, birthdate, student number, real name, grades, GPA, schedule, courses, notes, card text (except a deck the student shares on purpose, 071), and anything said to LAR.
5. **The server does the sums.** It works out XP, streaks and ranks from events and ignores totals sent by a phone.
6. **"Confirmed" means one thing:** the student controlled a mailbox at their school on that date. It is never drawn as a school's approval.
7. **Not the paid tier.** Sync between devices and a browser version stay in spec 056. Profiles, friends, the ladder and races are free.

## What was turned down

- **Our server signing in to the portal.** It would see passwords, and [ADR 0006](0006-one-repo.md) already retired a server that did.
- **Sending the portal's session cookie.** It opens the student's whole account to whoever holds it.
- **Trusting the phone's word that it signed in.** A changed app can say anything, and the checks that would catch it need a paid Apple account and a Play Store install. A portal sign-in alone stays "unconfirmed".
- **Real names and student numbers as identity.** They would make fakes obvious, and make a leak much worse.

## Consequences

- `PRIVACY.md` says "no IntPortal account, no IntPortal server". It is rewritten in the same release that ships online, not before. The draft is in [reference/online/PRIVACY-draft.md](../specs/reference/online/PRIVACY-draft.md).
- `PRODUCT.md` (Positioning), `ARCHITECTURE.md` (the first invariant), specs 055 and 056, and the website's privacy page change with it.
- The owner becomes responsible for other people's data under the Data Privacy Act (RA 10173): registration, breach notice within 72 hours, access and deletion.
- The gates in [reference/online/LAUNCH-GATES.md](../specs/reference/online/LAUNCH-GATES.md) come before any student outside the test group.
