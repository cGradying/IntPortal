//! What studying adds up to: each answer, the study day, the streak with its rest
//! days, and XP (spec 066). Pure: the caller gives the date and the time.

use crate::study::{Card, Deck, Rating, Stats};
use crate::today::Date;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// Different cards that make a study day, unless everything due is done sooner (C2).
pub const ENOUGH: u32 = 5;
/// The most XP cards pay in a day (C9).
pub const XP_CEILING: u32 = 400;
/// Answers are kept this long; the day's totals stay for good.
pub const KEEP_DAYS: i64 = 90;
/// A card left open pays no more time than this.
const MAX_MS: u32 = 60_000;
const REST_EVERY: u32 = 7;
const MAX_RESTS: u32 = 2;
/// How far the phone's date may fall behind the last study day and still count for that day (C4).
const SLACK: i64 = 2;

/// How the card was shown.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Face {
    Flash,
    Type,
    Choice,
    Tf,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Kind {
    /// The card's very first answer.
    New,
    Due,
    /// Nothing was due, or a miss that came back. The schedule doesn't change.
    Practice,
}

impl Kind {
    /// What an answer to `card`, as it was before it, counts as.
    pub fn of(practice: bool, card: &Card) -> Kind {
        match (practice, card.memory.reps) {
            (true, _) => Kind::Practice,
            (_, 0) => Kind::New,
            _ => Kind::Due,
        }
    }
}

/// One answered card (C1).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StudyEvent {
    /// 32 hex digits, given by the store when empty, so a copy is never counted twice.
    #[serde(default)]
    pub id: String,
    /// Unix seconds.
    pub at: i64,
    /// The phone's local date, and its minutes ahead of UTC.
    pub day: Date,
    pub utc_offset: i32,
    pub deck: String,
    pub card: String,
    pub face: Face,
    pub kind: Kind,
    pub rating: Rating,
    pub ms: u32,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct DayTotal {
    pub answers: u32,
    /// Different cards.
    pub cards: u32,
    pub right: u32,
    pub ms: u64,
    pub xp: u32,
    pub studied: bool,
}

/// What the student has left once an answer is saved.
#[derive(Debug, Clone, Copy)]
pub struct Left {
    pub due: usize,
    /// Every card in every deck.
    pub cards: usize,
}

impl Left {
    pub fn of(decks: &[Deck], now: i64) -> Left {
        Left { due: decks.iter().map(|d| d.due(now)).sum(), cards: decks.iter().map(|d| d.cards.len()).sum() }
    }
}

pub type Days = BTreeMap<Date, DayTotal>;

impl DayTotal {
    /// Counts one answer. `seen`: this card was answered earlier the same day.
    pub fn add(&mut self, e: &StudyEvent, seen: bool, left: Left) {
        self.answers = self.answers.saturating_add(1);
        self.right = self.right.saturating_add(u32::from(e.rating != Rating::Again));
        self.ms = self.ms.saturating_add(u64::from(e.ms.min(MAX_MS)));
        self.cards = self.cards.saturating_add(u32::from(!seen));
        self.xp = self.xp.max((self.xp.saturating_add(xp(e, seen))).min(XP_CEILING));
        let cleared = left.due == 0 && e.kind != Kind::Practice;
        self.studied |= cleared || self.cards as usize >= (ENOUGH as usize).min(left.cards);
    }

    /// Cards still to answer before today counts; 0 once it does.
    pub fn to_go(&self, left: Left) -> usize {
        if self.studied {
            return 0;
        }
        let more = (ENOUGH as usize).min(left.cards).saturating_sub(self.cards as usize);
        if left.due > 0 { more.min(left.due) } else { more }
    }
}

/// XP for one answer (C8). A flashcard pays the same for every rating, so an honest "Again" costs nothing.
pub fn xp(e: &StudyEvent, seen: bool) -> u32 {
    match (e.kind, e.face) {
        _ if seen => 0,
        (Kind::New | Kind::Practice, _) => 2,
        (Kind::Due, Face::Flash) => 6,
        (Kind::Due, _) if e.rating == Rating::Again => 4,
        (Kind::Due, _) => 10,
    }
}

/// The day an answer counts for (C4). A phone a little behind the last study day (a flight west, a clock set
/// back) counts for that day. One far behind follows its own date, so a clock that was wrong once can't lock
/// the streak.
pub fn day_for(today: Date, last: Option<Date>) -> Date {
    match last {
        Some(d) if d > today && d.days_since(today) <= SLACK => d,
        _ => today,
    }
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct Streak {
    /// Study days in a row. Rest days hold it and aren't counted in it.
    pub days: u32,
    /// Rest days left.
    pub rests: u32,
    /// Whether today is a study day yet.
    pub today: bool,
    /// The missed days rests covered in this streak.
    pub rested: Vec<Date>,
}

/// The streak as of `today`, worked out from the study days every time. A miss is covered while there are
/// rest days for all of it (C5): one to start with, one more every seven study days, two at most.
pub fn streak(days: &Days, today: Date) -> Streak {
    let today = day_for(today, days.keys().next_back().copied());
    let fresh = || Streak { rests: 1, ..Default::default() };
    let mut s = fresh();
    let mut last: Option<Date> = None;
    // Covers the days between two dates, or says the streak is over.
    let cover = |s: &mut Streak, from: Date, to: Date| {
        let missed = to.days_since(from) - 1;
        if missed > i64::from(s.rests) {
            return false;
        }
        s.rests -= missed.max(0) as u32;
        s.rested.extend((1..=missed).map(|n| from.add_days(n)));
        true
    };
    for (&day, _) in days.iter().filter(|(d, t)| t.studied && **d <= today) {
        if last.is_some_and(|l| !cover(&mut s, l, day)) {
            s = fresh();
        }
        s.days += 1;
        if s.days % REST_EVERY == 0 {
            s.rests = (s.rests + 1).min(MAX_RESTS);
        }
        last = Some(day);
    }
    match last {
        Some(l) if l == today => s.today = true,
        Some(l) if !cover(&mut s, l, today) => s = fresh(),
        _ => {}
    }
    s
}

/// What today adds up to so far.
pub fn so_far(days: &Days, today: Date) -> DayTotal {
    days.get(&day_for(today, days.keys().next_back().copied())).cloned().unwrap_or_default()
}

/// Answers on each of the seven days ending `today`, oldest first.
pub fn week(days: &Days, today: Date) -> [u32; 7] {
    let today = day_for(today, days.keys().next_back().copied());
    std::array::from_fn(|i| days.get(&today.add_days(i as i64 - 6)).map_or(0, |t| t.answers))
}

/// The study days behind the stats kept before this log: every day of the streak, whatever its count was, so
/// an update or an old backup never loses one.
pub fn from_stats(s: &Stats) -> Days {
    let mut days = Days::new();
    let mut put = |day: Date, answers: u32| {
        let t = days.entry(day).or_default();
        *t = DayTotal { answers: t.answers.max(answers), cards: t.cards.max(answers), studied: true, ..Default::default() };
    };
    for &(day, n) in s.days.iter().filter(|(_, n)| *n > 0) {
        put(day, n);
    }
    if let Some(last) = s.last_day {
        put(last, s.reviews_today);
        // A hand-edited backup can claim any streak; ten years is plenty.
        for i in 1..s.streak.min(3650) {
            put(last.add_days(-i64::from(i)), 0);
        }
    }
    days
}

/// The stats an older app reads from a backup.
pub fn to_stats(days: &Days) -> Stats {
    let Some((&last, t)) = days.iter().rfind(|(_, t)| t.studied) else { return Stats::default() };
    let recent = days.iter().filter(|(d, _)| last.days_since(**d) < 14).map(|(d, t)| (*d, t.answers)).collect();
    Stats {
        streak: streak(days, last).days,
        last_day: Some(last),
        reviews_today: t.answers,
        total_reviews: days.values().fold(0, |n, t| n.saturating_add(t.answers)),
        days: recent,
    }
}

/// A practice answer, for the store's and the backup's tests.
#[cfg(test)]
pub(crate) fn answered(card: &str, day: Date) -> StudyEvent {
    StudyEvent { id: String::new(), at: 0, day, utc_offset: 480, deck: "d".into(), card: card.into(), face: Face::Choice, kind: Kind::Practice, rating: Rating::Good, ms: 4_000 }
}

#[cfg(test)]
mod tests {
    use super::*;

    const MANY: Left = Left { due: 9, cards: 40 };

    fn d(n: i64) -> Date {
        Date::new(2026, 12, 1).add_days(n - 1)
    }

    fn ev(card: &str, kind: Kind, face: Face, rating: Rating) -> StudyEvent {
        StudyEvent { id: String::new(), at: 0, day: d(1), utc_offset: 480, deck: "a".into(), card: card.into(), face, kind, rating, ms: 4_000 }
    }

    fn practice(card: &str) -> StudyEvent {
        ev(card, Kind::Practice, Face::Choice, Rating::Good)
    }

    /// Study days on these days of December.
    fn on(days: impl IntoIterator<Item = i64>) -> Days {
        days.into_iter().map(|n| (d(n), DayTotal { studied: true, answers: 5, ..Default::default() })).collect()
    }

    #[test]
    fn c2_practice_alone_makes_a_study_day_at_five_different_cards() {
        let mut t = DayTotal::default();
        for c in ["1", "2", "3", "4"] {
            t.add(&practice(c), false, Left { due: 0, cards: 40 });
        }
        assert!(!t.studied);
        assert_eq!(t.to_go(Left { due: 0, cards: 40 }), 1);
        t.add(&practice("4"), true, Left { due: 0, cards: 40 });
        assert!(!t.studied, "the same card again isn't a fifth card");
        t.add(&practice("5"), false, Left { due: 0, cards: 40 });
        assert!(t.studied);
        assert_eq!((t.answers, t.cards), (6, 5));
    }

    #[test]
    fn c2_finishing_everything_due_makes_a_study_day() {
        let mut t = DayTotal::default();
        t.add(&ev("1", Kind::Due, Face::Type, Rating::Good), false, Left { due: 1, cards: 40 });
        assert!(!t.studied);
        assert_eq!(t.to_go(Left { due: 1, cards: 40 }), 1, "one due card is less than four more");
        t.add(&ev("2", Kind::Due, Face::Type, Rating::Again), false, Left { due: 0, cards: 40 });
        assert!(t.studied, "a miss counts as an answer");
    }

    #[test]
    fn c2_a_student_with_three_cards_needs_all_three() {
        let few = Left { due: 0, cards: 3 };
        let mut t = DayTotal::default();
        t.add(&practice("1"), false, few);
        t.add(&practice("2"), false, few);
        assert_eq!((t.studied, t.to_go(few)), (false, 1));
        t.add(&practice("3"), false, few);
        assert!(t.studied);
        assert_eq!(DayTotal::default().to_go(Left { due: 0, cards: 0 }), 0, "no cards, nothing to ask for");
    }

    #[test]
    fn c4_the_streak_is_the_same_whatever_the_clock_does() {
        let days = on(1..=6);
        assert_eq!(streak(&days, d(6)).days, 6);
        assert_eq!(streak(&days, d(5)).days, 6, "a flight west or a clock a day back changes nothing");
        assert_eq!((day_for(d(5), Some(d(6))), day_for(d(4), Some(d(6)))), (d(6), d(6)));
        assert_eq!(day_for(d(3), Some(d(6))), d(3), "far behind follows the phone");
        // A clock once set to next year leaves a stray day. It can't hold the streak or lock it.
        let mut stray = on(1..=6);
        stray.insert(d(400), DayTotal { studied: true, ..Default::default() });
        assert_eq!(streak(&stray, d(6)).days, 6);
        stray.insert(d(7), DayTotal { studied: true, ..Default::default() });
        assert_eq!(streak(&stray, d(7)).days, 7);
    }

    #[test]
    fn c5_a_rest_day_covers_a_miss_and_studying_earns_more() {
        let s = streak(&on([1, 2, 4]), d(4));
        assert_eq!((s.days, s.rests, s.rested), (3, 0, vec![d(3)]), "the first one is given");
        assert_eq!(streak(&on([1, 2, 4, 6]), d(6)).days, 1, "a second miss with none left starts over");
        let s = streak(&on(1..=7), d(7));
        assert_eq!((s.days, s.rests), (7, 2), "seven study days earn one");
        assert_eq!(streak(&on(1..=30), d(30)).rests, 2, "two at most");
        let s = streak(&on((1..=7).chain([10])), d(10));
        assert_eq!((s.days, s.rests), (8, 0), "two rests cover two days");
        let s = streak(&on((1..=7).chain([11])), d(11));
        assert_eq!((s.days, s.rests), (1, 1), "three missed days is a new streak, and it starts with one");
    }

    #[test]
    fn c5_today_is_never_a_miss_until_it_is_over() {
        let days = on(1..=3);
        assert_eq!((streak(&days, d(4)).days, streak(&days, d(4)).today, streak(&days, d(4)).rests), (3, false, 1));
        let s = streak(&days, d(5));
        assert_eq!((s.days, s.rests), (3, 0), "yesterday was missed, and rested");
        assert_eq!(streak(&days, d(6)).days, 0);
        assert_eq!(streak(&Days::new(), d(1)), Streak { rests: 1, ..Default::default() });
    }

    #[test]
    fn c8_xp_follows_recall() {
        use {Face::*, Kind::*, Rating::*};
        let pays = |k, f, r| xp(&ev("1", k, f, r), false);
        assert_eq!([pays(Due, Type, Good), pays(Due, Choice, Good), pays(Due, Tf, Good)], [10, 10, 10]);
        assert_eq!(pays(Due, Type, Again), 4);
        assert_eq!([Again, Hard, Good, Easy].map(|r| pays(Due, Flash, r)), [6; 4]);
        assert_eq!([pays(New, Type, Good), pays(New, Flash, Easy), pays(Practice, Type, Good)], [2, 2, 2]);
        assert_eq!(xp(&ev("1", Due, Type, Good), true), 0, "the same card again that day");
    }

    #[test]
    fn c9_a_day_has_a_ceiling() {
        let mut t = DayTotal::default();
        for i in 0..60 {
            t.add(&ev(&i.to_string(), Kind::Due, Face::Type, Rating::Good), false, MANY);
        }
        assert_eq!((t.xp, t.cards), (400, 60));
    }

    #[test]
    fn c1_a_card_left_open_counts_a_minute() {
        let mut t = DayTotal::default();
        t.add(&StudyEvent { ms: 3_600_000, ..practice("1") }, false, MANY);
        assert_eq!(t.ms, 60_000);
    }

    #[test]
    fn c23_an_update_keeps_the_whole_streak() {
        let old = Stats { streak: 60, last_day: Some(d(60)), reviews_today: 2, total_reviews: 900, days: vec![(d(58), 12), (d(59), 1), (d(60), 2)] };
        let days = from_stats(&old);
        assert_eq!(streak(&days, d(60)).days, 60);
        assert_eq!(streak(&days, d(61)).days, 60);
        assert_eq!(week(&days, d(60)), [0, 0, 0, 0, 12, 1, 2]);
        assert_eq!(to_stats(&days).streak, 60, "an older app reads the same streak");
        assert_eq!(from_stats(&Stats::default()), Days::new());
        let forged = Stats { streak: u32::MAX, last_day: Some(d(1)), ..Default::default() };
        assert_eq!(from_stats(&forged).len(), 3650);
    }

    #[test]
    fn week_counts_every_answer_and_shows_gaps_as_zero() {
        assert_eq!(week(&on([1, 3]), d(3)), [0, 0, 0, 0, 5, 0, 5]);
        assert_eq!(week(&on([3]), d(9)), [5, 0, 0, 0, 0, 0, 0]);
    }
}
