# 0007 An optional online layer; the phone stays the source of truth

**Status:** proposed, 2026-12-22. Amends [ADR 0002](0002-device-only-data.md) when accepted.

## Context

[ADR 0002](0002-device-only-data.md) keeps all student data on the phone and says a backend arrives only with a paid cloud tier. The owner now wants students to see each other: profiles with confirmed and unconfirmed accounts, streaks and study time, friends, a ladder and races. None of that can work on one phone alone.

ADR 0002 gave three reasons: PUP's terms, the privacy duties that come with grades on a server, and cost. Cost is no longer one: the stack in [ADR 0008](0008-online-backend.md) is free for the first thousand or more students a day by estimate. The other two still stand, and they shape what follows.

## Decision

1. **Online is a switch, off by default.** With it off, the app makes no request to IntPortal's server. Every feature that existed before it works the same.
2. **The phone is the source of truth.** Study events are written on the phone first and uploaded when there is signal. Nothing waits for the server.
3. **A short list goes up.** A nickname, a preset avatar, the student card's items, the campus if the student shows it, study events with hashed deck and card ids, and the streak and level to show.
4. **These never go up:** the portal password or session, birthdate, student number, real name, grades, GPA, schedule, courses, notes, section, and anything said to LAR. A scrambled form of the student number goes up once, so that one PUP account makes one profile; the server keeps only its own keyed scramble of it. Card text goes up in one case only: a race a confirmed student sends to a friend (073 C1), kept for seven days.
5. **The server does the sums that rank people.** XP and places come from events, never from totals a phone sends. The streak and level are the phone's word, shown and never ranked.
6. **"Confirmed" means one thing:** the student signed in to their PUP account in the app. The owner chose this on 2026-12-22. It gives them an IntPortal ID, such as `2026-293`. It is never drawn as a school's approval.
7. **Not the paid tier.** Sync between devices and a browser version stay in spec 056. Profiles, friends, the ladder and races are free. The only thing sold is looks for the student card, on the website (069 E).

## What was turned down

- **Our server signing in to the portal.** It would see passwords, and [ADR 0006](0006-one-repo.md) already retired a server that did.
- **Sending the portal's session cookie.** It opens the student's whole account to whoever holds it.
- **A code to the school mailbox as the main proof.** It is stronger, because the server checks it itself. It is also one more step, and nobody knows how many students use the mailbox. It stays as the tie-break when two phones claim one PUP account (070 C11).
- **Real names and student numbers as identity.** They would make fakes obvious, and make a leak much worse.

## Consequences

- The server takes the app's word that the sign-in happened. A changed app could claim a false one. The checks that would catch it need a paid Apple account and a Play Store install. So being confirmed unlocks the ladder and looks, never money, grades or another person's data.
- `PRIVACY.md` says "no IntPortal account, no IntPortal server". It is rewritten in the same release that ships online, not before. The draft is in [reference/online/PRIVACY-draft.md](../specs/reference/online/PRIVACY-draft.md).
- `PRODUCT.md` (Positioning), `ARCHITECTURE.md` (the first invariant), specs 055 and 056, and the website's privacy page change with it.
- The owner becomes responsible for other people's data under the Data Privacy Act (RA 10173): registration, breach notice within 72 hours, access and deletion.
- Before any student outside a small test group: the privacy page is in force, and delete, export, block and report all work (070 C20 to C23).
