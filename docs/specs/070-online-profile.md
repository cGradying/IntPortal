# 070 The online profile: unconfirmed and confirmed

**Status:** draft

## What changes for the student

A student can turn on an online profile: a nickname, an avatar, and their streak, level and study time for the people they choose. It belongs to the portal account they use in the app. It starts unconfirmed. A code sent to their school mailbox confirms it.

## Direction and references

- The owner, 2026-12-22: "a personal identity binded to their portal, with confirmed account and unconfirmed account, and they can see other people's stats".
- [ADR 0007](../adr/0007-optional-online-layer.md) says what may leave the phone. [ADR 0008](../adr/0008-online-backend.md) says where it goes. The [threat model](reference/online/THREAT-MODEL.md) and [launch gates](reference/online/LAUNCH-GATES.md) apply.
- No portal gives us a safe way to prove a sign-in to a server. PUP gives students a mailbox at `@iskolarngbayan.pup.edu.ph`, so the mailbox is the proof.

## Keep

- The whole app, offline, with no account.
- One encrypted file per student on the phone.
- Portal logins stay in the keychain and go only to the school.

## Behaviour

### A. Turning it on

- **C1. Off until asked for.** You has "Go online". Before anything is sent, one page lists what goes up and what never does, and the student agrees there.
- **C2. 18 and over, for now.** The phone already has the birthdate from the SIS sign-in. It checks it on the phone and sends only that the student is 18 or over. Without one, it asks for the birth year and needs 19 years between it and this one, because a year alone can't show 18. A younger student sees why, and keeps everything offline.
- **C3. Tied to the portal account.** The profile belongs to the student's file on the phone. Signing in to the portal as someone else shows that person's profile, or none. An own-schedule student (061) can have one too.
- **C4. Nickname and avatar.** A nickname of 3 to 16 letters, numbers, dots or underscores, unique and filtered for slurs and staff-like names. The avatar is a portal made from the app's own frames, motifs and ramps. No photos and no bio.
- **C5. Moving phones.** Turning it on shows a recovery code once. The code, or the confirmed mailbox, moves the profile to a new phone.

### B. Unconfirmed and confirmed

- **C6. Unconfirmed is the start.** A grey portal ring and the word "Unconfirmed". It can add friends, join a circle, and answer a friend's race. It can't join the ladder or send a race, because a race carries card text.
- **C7. Confirming.** The student types their school mailbox and enters the six-digit code sent to it. The code lasts 15 minutes and five tries, and three codes a day. Codes that can't be sent today aren't queued.
- **C8. What confirmed means.** A gold ring and "Confirmed PUP student mailbox". A tap says: "This person had a PUP mailbox when they confirmed. It isn't an endorsement by PUP."
- **C9. One mailbox, one profile.** The server keeps a keyed hash of the address, never the address. The mail service sees it to deliver the code.
- **C10. It lasts a school year,** then asks again, with a month's notice.
- **C11. Other schools.** A school's mailbox domain has to be listed first. Until then its students are unconfirmed, and the page says so.

### C. What others see

- **C12. Who sees it.** Friends and the student's league, to start. They can choose friends only, or anyone with a profile. A circle sees only the nickname, avatar, ring, and whether the person added to this week's goal.
- **C13. What they see.** Nickname, avatar, ring, level, streak, XP, minutes and study days this week, league tier, and the campus if the student shows it. Each stat has its own switch.
- **C14. What nobody sees.** Grades, GPA, courses, schedule, when they study, when they were last online. Other people's numbers change four times a day, at 00:00, 06:00, 12:00 and 18:00 Manila time, so a change can't be read as "studying now". A student's own numbers are live.
- **C15. The student sees it as others do,** from the same page.

### D. Sending

- **C16. Offline first.** Study events wait on the phone and go up in batches: at a session's end, on opening the app, and at most every 15 minutes. On mobile data, a day's events stay under 50 KB.
- **C17. Late is fine.** Events up to seven days late count for totals and XP.
- **C18. Never in the way.** No screen waits for the server. With no signal, the last known numbers show with their time.
- **C19. Who does which sum.** The server works out card XP and daily totals from the events, with the rule in 066 B, and turns down events it can't believe (threat model). Everything ranked uses only those. The streak, rest days and level come from the phone, are shown as they are, and are never ranked.

### E. Leaving

- **C20. Pause** hides the profile at once and stops sending.
- **C21. Delete** in You, and on the website for someone without the app, removes the profile, events, friendships and hash from the live database at once. The page says when recovery copies expire. A profile the owner removed for abuse keeps only its mailbox hash, for a year, so it can't come straight back. The privacy page says so.
- **C22. A copy.** "Download my online data" gives a readable file.
- **C23. Block and report** on every profile. A block works both ways and everywhere: profile, circle, league, race. In a shared circle or league each sees "Someone" in the other's place. Blocking also changes the student's friend code. A nickname reported by three confirmed people is hidden until the owner looks.

## Copy

- Button: "Go online". Page: "This goes up" and "This never leaves your phone".
- Rings: "Unconfirmed", "Confirmed PUP student mailbox".
- Under 18: "Online profiles are for students 18 and over for now. Everything else works the same."
- Code sent: "We sent a code to your school mailbox. Check Junk too."
- Codes used up today: "We've sent all of today's codes. Try again tomorrow."
- Delete: "Delete your online profile? Your notes, decks and streak stay on this phone."

## Data shape

- Server, D1: `accounts(id, pubkey, nick, avatar, campus?, tier, visibility, created)`, `confirmations(account, school, mailbox_hmac, at, expires)`, `events(id, account, day, at, deck_h, card_h, mode, kind, rating, right, ms)`, `days(account, day, cards, right, ms, xp)`, `shown(account, streak, level, rests)`, `blocks`, `reports`. Ids are random. Events fold into `days` after eight days and go, so exact times don't stay.
- `crates/intportal-core/src/online/`: types, outbox and signing are pure. The client is behind `net`, with a trait and a fake like `guard::Sis`. One fixed host, no cookies, no redirects.
- `src-tauri/src/commands/online.rs`, with its own lock. It never runs inside a portal sync.
- The key pair is in the keychain, under the student's file.
- `intportal-web` answers with a sample profile.

## Errors

- No signal: "You're offline. This will go up later."
- Nickname taken or not allowed: says which, and keeps what was typed.
- The server is off: online cards fold to one line, and the app is as it was before.
- A phone clock more than a day off: "Your phone's date looks wrong, so today's cards haven't gone up yet."

## Motion and Reduce Motion

Confirming closes the ring in gold, once. Reduce Motion shows it closed.

## Accessibility

The ring's state is always in words. The code field takes a pasted or suggested code.

## Out of scope

- Chat, comments, photos, bios.
- Sync between devices (056).
- Confirming by portal sign-in alone.

## Test map

| Criterion | Check |
|---|---|
| C1, C18 | a network test: with online off, no request to the host; with the server down, every tab opens |
| C2 | core test: 17 years 364 days, 18 today, a birth year 18 and 19 years back; the request carries only a yes |
| C3 | two students on one phone |
| C6 to C11 | server tests: wrong code, sixth try, fourth code, same mailbox twice, expiry |
| C12 to C15, C23 | server tests: every visibility against friend, league, circle, stranger and blocked; a session at 14:10 shows to others at 18:00 |
| C16, C17 | outbox tests: airplane mode, a crash mid-send, the same batch twice, eight days late |
| C19 | `server/xp-cases.json` run by Rust and TypeScript; a forged streak of 9,999 changes no rank |
| C20 to C23 | server tests; after a delete no table holds the id |

## Open questions

1. Has the owner a PUP mailbox to test with, and do the codes arrive?
2. Under 18: leave it closed, or add a guardian's consent later?
