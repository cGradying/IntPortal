//! Cards first (spec 075): a few cards before an app the student picked. Pure. The pass isn't stored: it is
//! worked out from the study log, so there is nothing to get out of step with it.

use crate::deadline::local_parts;
use crate::exam_run::CardRef;
use crate::study::{recall, Deck};
use crate::study_log::{Face, Habit, StudyEvent, ENOUGH};
use crate::today::Date;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

/// The end of the year 9999, for a time that never ends. JavaScript can hold it, unlike `i64::MAX`.
const ALWAYS: i64 = 253_402_300_799;
/// A card answered this lately isn't asked again (C7), in seconds.
const JUST_NOW: i64 = 10 * 60;
/// The five have to fall within this (C8). It is longer than `JUST_NOW`, so a card that was left out for being
/// answered nine minutes ago still counts once the rest are done.
const TOGETHER: i64 = 15 * 60;

/// A time in which the chosen apps open without asking, in Unix seconds, `until` not included. It has a start
/// so that a clock set back doesn't make it longer (C13).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct Span {
    pub from: i64,
    pub until: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct CardsFirst {
    pub on: bool,
    /// How long the apps stay open.
    pub minutes: u16,
    /// When "Open anyway" was last tapped, in Unix seconds. 0 for never.
    pub skipped: i64,
}

impl Default for CardsFirst {
    fn default() -> CardsFirst {
        CardsFirst { on: false, minutes: 15, skipped: 0 }
    }
}

impl CardsFirst {
    pub const MINUTES: [u16; 3] = [15, 30, 60];

    pub fn set_minutes(&mut self, minutes: u16) -> Result<(), String> {
        if !CardsFirst::MINUTES.contains(&minutes) {
            return Err("Pick 15, 30 or 60 minutes.".into());
        }
        self.minutes = minutes;
        Ok(())
    }

    /// When the chosen apps open without asking, from now on (C8, C11, C12). The phone keeps the list, so what
    /// opens them never has to read the store. Work it out again after an answer, an "Open anyway", or a change
    /// to the cards, the setting or the breaks.
    pub fn open(&self, decks: &[Deck], habit: &Habit, events: &[StudyEvent], now: i64, utc_offset: i32) -> Vec<Span> {
        let enough = enough(decks);
        if !self.on || enough == 0 {
            return vec![Span { from: 0, until: ALWAYS }];
        }
        let midnight = |d: Date| (d.days() * 1440 - i64::from(utc_offset)) * 60;
        let breaks = habit.breaks.iter().map(|b| Span { from: midnight(b.from), until: midnight(b.to.add_days(1)) });
        let pass = |from: i64| Span { from, until: from + i64::from(self.minutes) * 60 };
        let passes = walk(events, enough, now).0.into_iter().chain(Some(self.skipped)).map(pass);
        passes.chain(breaks).filter(|s| s.until > now).collect()
    }
}

/// How many cards open the apps: five, or every card when there are fewer.
fn enough(decks: &[Deck]) -> usize {
    decks.iter().map(|d| d.cards.len()).sum::<usize>().min(ENOUGH as usize)
}

type Id<'a> = (&'a str, &'a str);

/// The answers up to `now` that count, oldest first. Flashcards don't: "Good" five times takes five seconds (C4).
fn counted(events: &[StudyEvent], now: i64) -> Vec<(i64, Id<'_>)> {
    let mut out: Vec<_> = events.iter().filter(|e| e.face != Face::Flash && e.at <= now).map(|e| (e.at, (e.deck.as_str(), e.card.as_str()))).collect();
    out.sort_by_key(|(at, _)| *at);
    out
}

/// When the last pass began, and the answers since then that go towards the next. Each answer goes towards one
/// pass, so a single card more can't buy another.
fn walk(events: &[StudyEvent], enough: usize, now: i64) -> (Option<i64>, Vec<(i64, Id<'_>)>) {
    let (mut pass, mut towards) = (None, vec![]);
    for (at, id) in counted(events, now) {
        towards.retain(|(then, other)| *then >= at - TOGETHER && *other != id);
        towards.push((at, id));
        if towards.len() >= enough {
            pass = Some(at);
            towards.clear();
        }
    }
    (pass, towards)
}

/// The cards to ask now (C3, C7): the ones due, longest due first, then the ones not answered today, most
/// likely forgotten first, then any. It doesn't look at the pass, so "Five more" can use it too. There is always
/// something to ask when the apps are closed.
pub fn pick(decks: &[Deck], events: &[StudyEvent], now: i64, utc_offset: i32) -> Vec<CardRef> {
    let enough = enough(decks);
    let lately = now - JUST_NOW;
    let done = walk(events, enough, now).1.iter().filter(|(at, _)| *at >= lately).count();
    let just_now: HashSet<Id> = counted(events, now).into_iter().filter(|(at, _)| *at >= lately).map(|(_, id)| id).collect();
    let today = local_parts(now, utc_offset).0;
    let answered: HashSet<Id> = events.iter().filter(|e| e.day >= today && e.at <= now).map(|e| (e.deck.as_str(), e.card.as_str())).collect();
    let mut cards: Vec<(u8, f64, Id)> = decks
        .iter()
        .flat_map(|d| d.cards.iter().map(move |c| ((d.id.as_str(), c.id.as_str()), &c.memory)))
        .filter(|(id, _)| !just_now.contains(id))
        .map(|(id, m)| match m.due <= now {
            true => (0, m.due as f64, id),
            false => (1 + u8::from(answered.contains(&id)), recall(m, now), id),
        })
        .collect();
    cards.sort_by(|a, b| a.0.cmp(&b.0).then(a.1.total_cmp(&b.1)));
    cards.truncate(enough - done);
    cards.into_iter().map(|(_, _, (deck, card))| CardRef { deck: deck.into(), card: card.into() }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::study::{Card, Memory, Rating};
    use crate::study_log::{Break, Kind};

    const MANILA: i32 = 480;
    /// 2026-12-07 12:00 in Manila.
    const NOON: i64 = 1_796_616_000;
    const MIN: i64 = 60;
    const DAY: i64 = 86_400;

    fn dec(d: u8) -> Date {
        Date::new(2026, 12, d)
    }
    /// A card answered `ago` days back and due in `due` days.
    fn known(id: &str, ago: i64, due: i64, stability: f64) -> Card {
        let memory = Memory { due: NOON + due * DAY, reps: 3, stability, last_review: Some(NOON - ago * DAY), ..Memory::new(0) };
        Card { id: id.into(), front: id.into(), back: id.into(), accepted: vec![], wrong: vec![], memory }
    }
    fn deck(id: &str, cards: Vec<Card>) -> Deck {
        Deck { id: id.into(), name: id.into(), subject: None, cards }
    }
    /// Cards "1" to "n", none of them due.
    fn easy(n: usize) -> Vec<Deck> {
        vec![deck("d", (1..=n).map(|i| known(&i.to_string(), 1, 9, 10.0)).collect())]
    }
    fn answer(card: &str, at: i64) -> StudyEvent {
        let day = crate::deadline::local_parts(at, MANILA).0;
        StudyEvent { id: String::new(), at, day, utc_offset: MANILA, deck: "d".into(), card: card.into(), face: Face::Choice, kind: Kind::Practice, rating: Rating::Good, ms: 4_000 }
    }
    /// One answer to each card, `step` seconds apart, the last at `end`.
    fn answers(cards: &[&str], end: i64, step: i64) -> Vec<StudyEvent> {
        cards.iter().rev().enumerate().map(|(i, c)| answer(c, end - i as i64 * step)).collect()
    }
    fn ids(got: &[CardRef]) -> Vec<&str> {
        got.iter().map(|c| c.card.as_str()).collect()
    }
    const ON: CardsFirst = CardsFirst { on: true, minutes: 15, skipped: 0 };
    /// Until when it is open now, or 0.
    fn until(set: CardsFirst, decks: &[Deck], events: &[StudyEvent], now: i64) -> i64 {
        held(&set.open(decks, &Habit::default(), events, now, MANILA), now)
    }
    /// What the phone does with the list.
    fn held(spans: &[Span], now: i64) -> i64 {
        spans.iter().filter(|s| (s.from..s.until).contains(&now)).map(|s| s.until).max().unwrap_or(0)
    }

    #[test]
    fn c3_due_cards_come_first_then_the_ones_fading() {
        let decks = [
            deck("a", vec![known("late", 9, -3, 2.0), known("strong", 2, 9, 90.0), known("fading", 2, 9, 1.0)]),
            deck("b", vec![known("later", 9, -1, 2.0), known("middling", 2, 9, 5.0), known("today", 0, 9, 0.1)]),
        ];
        let mut events = answers(&["today"], NOON - 60 * MIN, 0);
        events[0].deck = "b".into();
        assert_eq!(ids(&pick(&decks, &events, NOON, MANILA)), ["late", "later", "fading", "middling", "strong"]);
        // Only a card already answered today is left to make five.
        let decks = [deck("b", decks[1].cards.clone()), deck("a", decks[0].cards[..2].to_vec())];
        assert_eq!(ids(&pick(&decks, &events, NOON, MANILA)), ["late", "later", "middling", "strong", "today"]);
    }

    #[test]
    fn c3_the_same_card_id_in_two_decks_is_two_cards() {
        let decks = [deck("a", vec![known("1", 1, 9, 5.0)]), deck("d", vec![known("1", 1, 9, 5.0)])];
        assert_eq!(pick(&decks, &[], NOON, MANILA).len(), 2);
        assert_eq!(pick(&decks, &answers(&["1"], NOON, 0), NOON, MANILA), [CardRef { deck: "a".into(), card: "1".into() }]);
    }

    #[test]
    fn c7_cards_just_answered_come_off_the_five() {
        let decks = easy(9);
        let events = answers(&["1", "2", "2"], NOON - MIN, 20);
        let got = pick(&decks, &events, NOON, MANILA);
        assert_eq!(got.len(), 3, "2 was answered twice and counts once");
        assert!(!ids(&got).contains(&"1") && !ids(&got).contains(&"2"));
        assert_eq!(pick(&decks, &events, NOON + 12 * MIN, MANILA).len(), 5, "ten minutes later they don't");
    }

    #[test]
    fn c8_five_different_cards_open_it_from_the_last_answer() {
        let decks = easy(9);
        assert_eq!(until(ON, &decks, &answers(&["1", "2", "3", "4"], NOON, 20), NOON), 0);
        assert_eq!(until(ON, &decks, &answers(&["1", "2", "3", "4", "4"], NOON, 20), NOON), 0, "four different ones");
        let five = answers(&["1", "2", "3", "4", "5"], NOON, 20);
        assert_eq!(until(ON, &decks, &five, NOON), NOON + 15 * MIN);
        assert_eq!(until(CardsFirst { minutes: 60, ..ON }, &decks, &five, NOON), NOON + 60 * MIN);
        assert_eq!(until(ON, &decks, &five, NOON + 15 * MIN), 0, "and then it asks again");
    }

    #[test]
    fn c8_an_answer_goes_towards_one_pass() {
        let decks = easy(12);
        let mut events = answers(&["1", "2", "3", "4", "5"], NOON, 20);
        events.extend(answers(&["6"], NOON + 14 * MIN, 0));
        assert_eq!(until(ON, &decks, &events, NOON + 14 * MIN), NOON + 15 * MIN, "one card more buys nothing");
        events.extend(answers(&["7", "8", "9", "10"], NOON + 16 * MIN, 5));
        assert_eq!(until(ON, &decks, &events, NOON + 16 * MIN), NOON + 31 * MIN, "four more do");
    }

    #[test]
    fn c4_flashcards_open_nothing() {
        let decks = easy(9);
        let flash: Vec<_> = answers(&["1", "2", "3", "4", "5"], NOON, 1).into_iter().map(|e| StudyEvent { face: Face::Flash, ..e }).collect();
        assert_eq!((until(ON, &decks, &flash, NOON), pick(&decks, &flash, NOON, MANILA).len()), (0, 5));
    }

    #[test]
    fn c10_five_more_are_five_others() {
        let five = answers(&["1", "2", "3", "4", "5"], NOON, 20);
        let more = pick(&easy(12), &five, NOON, MANILA);
        assert_eq!(more.len(), 5);
        assert!(!ids(&more).iter().any(|id| ["1", "2", "3", "4", "5"].contains(id)));
        assert!(pick(&easy(5), &five, NOON, MANILA).is_empty(), "with no others the button isn't there");
    }

    #[test]
    fn c8_five_cards_spread_over_the_day_open_nothing() {
        let events = answers(&["1", "2", "3", "4", "5"], NOON, 30 * MIN);
        assert_eq!(until(ON, &easy(9), &events, NOON), 0);
    }

    #[test]
    fn c8_with_fewer_than_five_cards_every_card_is_enough() {
        let decks = easy(3);
        assert_eq!(pick(&decks, &[], NOON, MANILA).len(), 3);
        assert_eq!(until(ON, &decks, &answers(&["1", "2"], NOON, 20), NOON), 0);
        assert_eq!(until(ON, &decks, &answers(&["1", "2", "3"], NOON, 20), NOON), NOON + 15 * MIN);
    }

    /// The two rules have to agree: nobody gets an empty stack in front of a closed app, and what `pick` left out
    /// as just answered still counts once the rest are done.
    #[test]
    fn c7_c8_finishing_what_was_picked_always_opens_it() {
        for (size, ago, n) in [3, 5, 9].into_iter().flat_map(|s| (0..=20).flat_map(move |a| (0..=5).map(move |n| (s, a, n)))) {
            let decks = easy(size);
            let mut events = answers(&["1", "2", "3", "4", "5"][..n.min(size)], NOON - ago * MIN, 10);
            if until(ON, &decks, &events, NOON) > NOON {
                continue;
            }
            let left = pick(&decks, &events, NOON, MANILA);
            assert!(!left.is_empty(), "{size} cards, {n} answered {ago} minutes ago");
            let end = NOON + 30 * left.len() as i64;
            events.extend(answers(&ids(&left), end, 30));
            assert!(until(ON, &decks, &events, end) > end, "{size} cards, {n} answered {ago} minutes ago, then the other {}", left.len());
        }
    }

    #[test]
    fn c11_open_anyway_gives_the_same_time() {
        assert_eq!(until(CardsFirst { skipped: NOON, ..ON }, &easy(9), &[], NOON), NOON + 15 * MIN);
        assert_eq!(until(CardsFirst { skipped: NOON, minutes: 30, ..ON }, &easy(9), &[], NOON), NOON + 30 * MIN);
    }

    #[test]
    fn c12_it_asks_nothing_when_off_without_cards_or_on_a_break() {
        assert_eq!(until(CardsFirst::default(), &easy(9), &[], NOON), ALWAYS, "off to start");
        assert_eq!(until(ON, &[], &[], NOON), ALWAYS);
        assert_eq!(until(ON, &easy(0), &[], NOON), ALWAYS);
        let habit = |from, to| Habit { breaks: vec![Break { from: dec(from), to: dec(to) }], ..Habit::default() };
        let at = |h: &Habit, now| held(&ON.open(&easy(9), h, &[], NOON, MANILA), now);
        let end = NOON + DAY + DAY / 2;
        assert_eq!(at(&habit(5, 8), NOON), end, "midnight at the end of the 8th, in Manila");
        assert_eq!((at(&habit(8, 8), NOON), at(&habit(8, 8), end - DAY)), (0, end), "a planned one is in the list, and starts by itself");
        assert_eq!(ON.open(&easy(9), &habit(5, 6), &[], NOON, MANILA), [], "it is over");
    }

    #[test]
    fn c13_a_clock_set_back_gives_nothing() {
        let events = answers(&["1", "2", "3", "4", "5"], NOON, 20);
        assert_eq!(held(&ON.open(&easy(9), &Habit::default(), &events, NOON, MANILA), NOON - DAY), 0, "nor does the list the phone kept");
        assert_eq!(until(ON, &easy(9), &events, NOON - 60 * MIN), 0);
        assert_eq!(until(CardsFirst { skipped: NOON, ..ON }, &easy(9), &[], NOON - MIN), 0);
        assert_eq!(pick(&easy(9), &events, NOON - 60 * MIN, MANILA).len(), 5);
    }

    #[test]
    fn only_the_three_lengths() {
        let mut set = ON;
        assert!(set.set_minutes(5).is_err() && set.minutes == 15);
        assert!(set.set_minutes(30).is_ok() && set.minutes == 30);
    }
}
