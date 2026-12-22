# 070 The online profile: unconfirmed and confirmed

**Status:** draft

## What changes for the student

A student can turn on an online profile: a nickname, an avatar, and their streak, level and study time for the people they choose. It belongs to the portal account they use in the app. It starts unconfirmed. Signing in to PUP inside the app confirms it and gives the student an IntPortal ID, such as `2026-293`.

## Direction and references

- The owner, 2026-12-22: "a personal identity binded to their portal, with confirmed account and unconfirmed account, and they can see other people's stats".
- [ADR 0007](../adr/0007-optional-online-layer.md) says what may leave the phone. [ADR 0008](../adr/0008-online-backend.md) says where it goes. The [threat model](reference/online/THREAT-MODEL.md) and [launch gates](reference/online/LAUNCH-GATES.md) apply.
- The owner, later the same day: the key to confirming is "that they logged in to the PUP system". That makes a verified student in our database with their own ID, "like 2026-293", and their data is saved there, "but not personal data like grades". Also: 18 and over is right, since the app is for college students.
- No portal can tell our server that a sign-in happened, so the server takes the app's word for it. What that allows, and what limits it, is in the threat model.

## Keep

- The whole app, offline, with no account.
- One encrypted file per student on the phone.
- Portal logins stay in the keychain and go only to the school. Confirming uses the sign-in the app already does. It never adds one.

## Behaviour

### A. Turning it on

- **C1. Off until asked for.** You has "Go online". Before anything is sent, one page lists what goes up and what never does, and the student agrees there.
- **C2. 18 and over, for now.** The phone already has the birthdate from the SIS sign-in. It checks it on the phone and sends only that the student is 18 or over. Without one, it asks for the birth year and needs 19 years between it and this one, because a year alone can't show 18. A younger student sees why, and keeps everything offline.
- **C3. Tied to the portal account.** The profile belongs to the student's file on the phone. Signing in to the portal as someone else shows that person's profile, or none. An own-schedule student (061) can have one too.
- **C4. Nickname and avatar.** A nickname of 3 to 16 letters, numbers, dots or underscores, unique and filtered for slurs and staff-like names. The avatar is a portal made from the app's own frames, motifs and ramps. No photos and no bio.
- **C5. Moving phones.** Turning it on shows a recovery code once. The code moves the profile to a new phone. Without it, signing in to the same PUP account there and entering a code sent to the student's school mailbox does. The old phone is told, and its key stops working.

### B. Unconfirmed and confirmed

- **C6. Unconfirmed is the start.** A grey portal ring and the word "Unconfirmed". It can add friends, join a circle, and answer a friend's race. It can't join the ladder or send a race, because a race carries card text.
- **C7. Confirming.** When the student is online and the app signs in to the SIS or eMabini, the profile becomes confirmed. There is nothing else to do. The password, the session and the pages stay on the phone.
- **C8. The IntPortal ID.** Confirming gives a number: the year, a dash, and the order they joined in that year (`2026-293`). It never changes and is never given to anyone else. It isn't the PUP student number and can't be turned into it. It is shown to whoever may see the profile, and it can't be used to look someone up.
- **C9. One PUP account, one profile.** The phone sends a scrambled form of the student number, once. The server scrambles it again with its own key, keeps only that, and never logs it.
- **C10. It keeps itself fresh.** Each later sign-in renews it. After six months without one the ring turns grey. The ID stays, and the next sign-in turns it gold.
- **C11. Two claims to one account.** A PUP account that already has a profile can't be taken by signing in alone, because classmates often know each other's student numbers. The second phone needs the recovery code or the mailbox code. Until then it stays unconfirmed, and the first keeps its ring. If the first phone also enters a mailbox code, both are held and the owner decides: a mailbox shows a PUP student, not which one. These are the only uses of the mailbox.
- **C24. What the ring says.** "Confirmed PUP student". A tap says: "They signed in to PUP in the app. It isn't an endorsement by PUP."
- **C25. Other schools.** Only a portal the app can sign in to can confirm. Until a school has one, its students are unconfirmed, and the page says so.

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
- **C21. Delete** in You, and on the website for someone without the app, removes the profile, events, friendships, card and scrambled number from the live database at once. The page says when recovery copies expire. A profile the owner removed for abuse keeps only its scrambled student number, for a year, so it can't come straight back. The privacy page says so.
- **C22. A copy.** "Download my online data" gives a readable file.
- **C23. Block and report** on every profile. A block works both ways and everywhere: profile, circle, league, race. In a shared circle or league each sees "Someone" in the other's place. Blocking also changes the student's friend code. A nickname reported by three confirmed people is hidden until the owner looks.

## Copy

- Button: "Go online". Page: "This goes up" and "This never leaves your phone".
- Rings: "Unconfirmed", "Confirmed PUP student".
- Confirmed: "You're confirmed. Your IntPortal ID is {id}."
- On the old phone: "Your profile moved to another phone. Not you? Tell us."
- Under 18: "Online profiles are for students 18 and over for now. Everything else works the same."
- Already taken: "This PUP account already has a profile. Use your recovery code, or the code we sent to your school mailbox."
- Delete: "Delete your online profile? Your notes, decks and streak stay on this phone."

## Data shape

- Server, D1: `accounts(id, pubkey, nick, avatar, campus?, tier, visibility, created)`, `confirmations(account, school, person_hmac, at, renewed)`, `ids(number, year, account)`, `items(account, item, day)` for the card (069), `events(id, account, day, at, deck_h, card_h, mode, kind, rating, right, ms)`, `days(account, day, cards, right, ms, xp)`, `shown(account, streak, level, rests)`, `blocks`, `reports`. Ids are random. Events fold into `days` after eight days and go, so exact times don't stay.
- `crates/intportal-core/src/online/`: types, outbox and signing are pure. The client is behind `net`, with a trait and a fake like `guard::Sis`. One fixed host, no cookies, no redirects.
- `src-tauri/src/commands/online.rs`, with its own lock. It never runs inside a portal sync. The sync leaves a note, "signed in to PUP at this time", and the outbox sends it.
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

## Test map

| Criterion | Check |
|---|---|
| C1, C18 | a network test: with online off, no request to the host; with the server down, every tab opens |
| C2 | core test: 17 years 364 days, 18 today, a birth year 18 and 19 years back; the request carries only a yes |
| C3 | two students on one phone |
| C6 to C11, C24, C25 | server tests: two phones at once get two different IDs, a deleted ID is never reused, the same PUP account twice with no code, a wrong code, the right one, and codes on both sides, six months and a day. Core tests: a failed sign-in, the demo and own schedule never confirm; the request holds no password, cookie, page or student number |
| C12 to C15, C23 | server tests: every visibility against friend, league, circle, stranger and blocked; a session at 14:10 shows to others at 18:00 |
| C16, C17 | outbox tests: airplane mode, a crash mid-send, the same batch twice, eight days late |
| C19 | `server/xp-cases.json` run by Rust and TypeScript; a forged streak of 9,999 changes no rank |
| C20 to C23 | server tests; after a delete no table holds the id |

## Open questions

1. Should the ladder also ask for the mailbox code, if fakes turn up in the closed test?
