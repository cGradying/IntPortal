# 069 The student card

**Status:** building (approved by the owner, 2026-12-22; the rules and data first, the looks with the redesign, and part E last, when the shop is ready)

## What changes for the student

They get an IntPortal card of their own to make look how they like and show to other people. Studying earns Fame, and Fame buys frames, backgrounds, stickers and titles for the card. Some items come out only at certain times of the school year. Someone who wants to support the app can buy a supporter frame on the website.

## Direction and references

- The owner, 2026-12-22: "I want to create a specialized student ID card they can personalize and show to other people", with limited-time items and things bought "with a currency, fame, or any points system… just by studying to customize their ID". It is also what keeps the streak fun (066).
- The owner, the same day, on real money: "only DLCs and not features, like supporter frames connected to my website", with "a one-time special key" that puts a special effect on their ID, or claimed through our database. Frames for Fame as well. Limited items come back every year.
- The owner, the same day: no screen work for now. This spec settles the rules and the data. How the card looks is picked in the redesign.
- `PRODUCT.md`: never imply it's official.

## Keep

- XP and what it does (066 B, 072). Fame is separate.
- 066's rules: no guilt, no lives, no random rewards, and a grade never turns into points.

## Behaviour

### A. The card

- **C1. Everyone has one,** offline, from the first launch. It shows a nickname, a portal avatar, the streak and the level.
- **C2. The number.** A confirmed student's card carries their IntPortal ID, such as `2026-293` (070 C8). Without one, that line says "Not confirmed".
- **C3. What they can add:** campus, program and year, each typed or picked by them and off to start.
- **C4. What it never shows:** the PUP student number, birthdate, grades or GPA.
- **C5. It can't pass for a school ID.** No seal, no school wordmark, no PUP ID layout, and the words "IntPortal card. Not a school ID." on the front in every picture made of it.
- **C6. Showing it.** Full screen to hold up, a QR to add as a friend (071 C1), or a picture to save and post. The picture leaves out the QR unless the student asks for it.

### B. Fame

- **C7. Earned by studying.** One Fame for every 10 XP, plus 20 at 7 days of streak, 100 at 30 and 300 at 100. Each streak mark pays once a term, on the day the streak gets there. A streak carried into a new term pays again once that many of its days are in the term, so keeping one is never worth less than starting over. A term is August to January or February to July, until 072's season dates replace that.
- **C8. Spending changes nothing else.** XP, level, streak and place on the ladder never go down when Fame is spent.
- **C9. Past study counts.** On the first launch with this, a student gets Fame for the streak and reviews already on the phone, once. A review from before the study log pays as a flashcard, 6 XP, up to 1,000 Fame in all.
- **C10. Fame can't be given, traded or bought.** Money never turns into Fame.

### C. Items

- **C11. Kinds:** frame, background, card material, sticker, title, flame, LAR pose. A card wears one of each, and up to five stickers.
- **C12. Four ways to get one,** always written on the item: a price in Fame, a mark reached (a level, a streak, a finished exam run), a season tier (072 C7), or a supporter key (part E). An item has one way only, so nothing earned by studying is also sold.
- **C13. No boxes and no chance.** What it costs and what it is are shown before buying.
- **C14. Limited items** come with the school year: enrolment, midterms, finals, Pasko, graduation. Each shows its last day, and comes back the next year. Owned items are kept for good.
- **C15. No pressure.** The app never sends a notification about an item, and no timer counts down outside the item's own page.
- **C16. Items work offline.** They come with the app, with their dates. No download is needed to wear one.

### D. Across phones

- **C17. With a profile,** the card, the items and the Fame spent are saved with it and come back on a new phone (070 C5). Without one they are in the backup.
- **C18. Two phones.** Items owned on either are owned on both. If that spends more Fame than was earned, the items stay and the balance stops at zero.

### E. Supporter items

- **C19. Looks, never features.** A supporter item is a frame or an effect on the card. It gives no XP, no Fame, no rest day, no place on the ladder, and no part of the app that others don't have.
- **C20. Sold on the website only,** through a payment company's own page. IntPortal never sees a card or wallet number. The app shows the items and says "From a supporter key". It has no price and no buy button.
- **C21. Two ways to receive it.** The buyer gets a key (`IP-7KQF-2MXD-9RTA-HV4C`) to type or paste in the app. Or they give their IntPortal ID on the website, and the item is waiting on that card.
- **C22. A key works once.** It puts the item on one card for good. A used key says it was used, and nothing about who used it. A key can be a gift.
- **C23. It needs a profile** (070), because the server has to mark the key as used. After that it works with no signal: the phone keeps a signed note from the server that the item is owned, and it comes back on a new phone with the profile.
- **C24. Refunds.** A key that hasn't been used can be refunded for 14 days. A refund the payment company makes later takes the item off the card, and the card shows the plain one.
- **C25. Supporters aren't ranked.** No list of supporters, no amount shown, and the ladder doesn't mark them.
- **C26. App stores.** Keys work because the app is installed from the website and GitHub. If it goes on the App Store or Google Play, that build hides supporter items until they go through the store's own payments.

### F. Milestones

Added 2026-12-23, from the research into what keeps people coming back. The items' looks come with the redesign.

- **C27. Shown before they're reached.** Every milestone (C12 calls it a mark) is on the card's page from the first day, with the look it unlocks and how far along the student is: "18 of 30 days".
- **C28. The milestones.** Days of streak: 7, 30, 100. Right answers in all: 100, 500, 2,000. Exam runs finished: 1, 3, 10. Levels: 5, 10, 20. A day adds its right answers, practice included, up to the number of different cards answered that day, so one card over and over doesn't count. Reviews from before the study log weren't marked right or wrong, and add none. An exam run is finished when the student says how it went (067 C9).
- **C29. Once reached, always reached.** Ending a streak, deleting a deck or clearing old answers takes nothing back.
- **C30. Told once, in place.** The next results screen shows any milestone reached since the last one, with its look, because some are reached outside a session: an exam run, a quest, cards first (075). Those reached before the update that brings this aren't announced. No notification, and nothing on Today.

## Copy

- "IntPortal card. Not a school ID."
- Milestones: "{n} of {m} days", "{n} of {m} right answers", "{n} of {m} exam runs", "Level {n} of {m}". Reached: "Yours."
- No ID yet: "Not confirmed"
- Item: "{n} Fame", "Reach a 30-day streak", "Ginto, any season", "Until 18 Dec. Back next year."
- Supporter: "From a supporter key", "Enter a key". Used: "This key was already used." Wrong: "That key doesn't work. Check for a typo." Added: "Salamat! It's on your card."
- Not enough: "{n} more Fame. About {d} days at your pace."

## Data shape

- `crates/intportal-core/src/card.rs` (pure): `Card { nick, avatar, campus, program, year, wearing, owned, edited }` with `write`, `get`, `wear`, `take_off`, `worn` and `balance`; `Item { id, kind, get: Price | Mark, season }`; `Facts { days, habit, exam_runs, today }`; `earned(facts)`; `can_get(item, items, facts) -> Result<(), Why>`; `merge(a, b)`. `Tier` and `Key` items come with the server.
- Fame is worked out, not stored: earned from the study days, less what was spent. The store keeps the card, with `owned(item, price, day)` in it.
- Milestones: `card::MARKS` is the list (C28) and `Facts::progress(mark)` says how far along each one is (C27). The card keeps the ones already told (C30).
- `write` refuses the nine digits of a PUP student number, with or without anything between the year and the rest (C4). Digits split up in other ways get through, because refusing any nine would refuse "SY 2026-2027, 1st year" too. It also drops characters nobody can see. A profile's server has to check the same, since a file can be edited by hand.
- Server: `keys(hash, item, order_ref, made, used_by, used_at, revoked)`. A key is 80 random bits, and only its hash is kept. Orders hold the payment company's reference and the item, not a name.
- `Owned { item, account, signature }` on the phone, checked with the server's public key.
- The items will be one table in the core, so the phone and the tests read the same list. It is filled with the redesign, when they have a look. Until then the rules take the list as an argument.

What a term of 18 weeks pays, from the simulation behind 066's XP, to price items by. Cards only: the daily goal adds 2 Fame a day, and the streak marks up to 420.

| Student | Fame a term |
|---|---|
| 20 new cards a week, all reviews as a quiz | 1,360 |
| 10 new cards a week, all reviews as a quiz | 690 |
| 5 new cards a week, 5 reviews a day | 320 |

## Errors

- The phone's date is wrong: a limited item can be bought early. It costs Fame either way, so nothing stops it.
- No signal when entering a key: "You're offline. Your key is safe, try again later."
- Ten wrong keys in a day: "Try again tomorrow."
- An item the app no longer has: the card shows the plain one, and the Fame comes back.

## Motion and Reduce Motion

Picked in the redesign.

## Accessibility

The card reads as one sentence. An item's kind, price and state are words, not only colour.

## Out of scope

- The look of the card and the items. The redesign.
- Selling Fame, XP, rest days, or anything that isn't a look.
- Subscriptions.
- A photo of the student on the card.

## Test map

| Criterion | Check |
|---|---|
| C2 to C5 | core test: no field for the student number, birthdate or a grade; a screenshot when the card is drawn |
| C7 to C9 | `cargo test -p intportal-core card`: Fame from known days, a streak mark once a term, spending leaves XP alone, the first-launch grant once |
| C12, C14 | table tests: every item has one way to get it; the day before, during and after a season, and next year |
| C27 to C29 | `cargo test -p intportal-core card`: how far along each one is, and each one kept after the streak ends and after old answers are cleared |
| C30 | `vitest`, with the screen |
| C13 | a test that nothing in `card.rs` draws a random number |
| C17, C18 | `merge` tests: same item twice, overspent, a backup from before this |
| C19, C12 | a table test: a `Key` item is a frame or an effect and has no other way to get it; owning every one changes no XP, Fame or rank |
| C21 to C24 | server tests: a key used twice at the same moment works once, a wrong key, the eleventh try, a refund before and after use, the same payment message twice. Core test: a note signed by someone else is refused |

## Open questions

None. The owner picks the payment company and the prices.
