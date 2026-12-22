# 069 The student card

**Status:** draft

## What changes for the student

They get an IntPortal card of their own to make look how they like and show to other people. Studying earns Fame, and Fame buys frames, backgrounds, stickers and titles for the card. Some items come out only at certain times of the school year.

## Direction and references

- The owner, 2026-12-22: "I want to create a specialized student ID card they can personalize and show to other people", with limited-time items and things bought "with a currency, fame, or any points system… just by studying to customize their ID". It is also what keeps the streak fun (066).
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

- **C7. Earned by studying.** One Fame for every 10 XP, plus 20 at 7 days of streak, 100 at 30 and 300 at 100. Each streak mark pays once a term.
- **C8. Spending changes nothing else.** XP, level, streak and place on the ladder never go down when Fame is spent.
- **C9. Past study counts.** On the first launch with this, a student gets Fame for the streak and reviews already on the phone, once.
- **C10. It can't be given, traded or bought.**

### C. Items

- **C11. Kinds:** frame, background, card material, sticker, title, flame, LAR pose. A card wears one of each, and up to five stickers.
- **C12. Three ways to get one,** always written on the item: a price in Fame, a mark reached (a level, a streak, a finished exam run), or a season tier (072 C7).
- **C13. No boxes and no chance.** What it costs and what it is are shown before buying.
- **C14. Limited items** come with the school year: enrolment, midterms, finals, Pasko, graduation. Each shows its last day, and comes back the next year. Owned items are kept for good.
- **C15. No pressure.** The app never sends a notification about an item, and no timer counts down outside the item's own page.
- **C16. Items work offline.** They come with the app, with their dates. No download is needed to wear one.

### D. Across phones

- **C17. With a profile,** the card, the items and the Fame spent are saved with it and come back on a new phone (070 C5). Without one they are in the backup.
- **C18. Two phones.** Items owned on either are owned on both. If that spends more Fame than was earned, the items stay and the balance stops at zero.

## Copy

- "IntPortal card. Not a school ID."
- No ID yet: "Not confirmed"
- Item: "{n} Fame", "Reach a 30-day streak", "Ginto, any season", "Until 18 Dec. Back next year."
- Not enough: "{n} more Fame. About {d} days at your pace."

## Data shape

- `crates/intportal-core/src/card.rs` (new, pure): `Card { nick, avatar, shows, wearing }`, `Item { id, kind, get: Price(u32) | Mark(Mark) | Tier(Tier), season: Option<Season> }`, `fame(days, marks, spent) -> u32`, `can_get(item, facts, today) -> Result<(), Why>`, `merge(a, b)`.
- Fame is worked out, not stored: earned from the study days and marks, less what was spent. The store keeps `bought(item, price, day)` and `wearing`.
- The items are one table in the core, so the phone and the tests read the same list.

## Errors

- The phone's date is wrong: a limited item can be bought early. It costs Fame either way, so nothing stops it.
- An item the app no longer has: the card shows the plain one, and the Fame comes back.

## Motion and Reduce Motion

Picked in the redesign.

## Accessibility

The card reads as one sentence. An item's kind, price and state are words, not only colour.

## Out of scope

- The look of the card and the items. The redesign.
- Real money. The app stores would require their own payments, which need a paid Apple account, and the card is meant to show study.
- A photo of the student on the card.

## Test map

| Criterion | Check |
|---|---|
| C2 to C5 | core test: no field for the student number, birthdate or a grade; a screenshot when the card is drawn |
| C7 to C9 | `cargo test -p intportal-core card`: Fame from known days, a streak mark once a term, spending leaves XP alone, the first-launch grant once |
| C12, C14 | table tests: every item has one way to get it; the day before, during and after a season, and next year |
| C13 | a test that nothing in `card.rs` draws a random number |
| C17, C18 | `merge` tests: same item twice, overspent, a backup from before this |

## Open questions

1. Is "Fame" the name?
2. Do limited items come back each year (assumed), or never?
