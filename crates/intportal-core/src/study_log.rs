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
/// XP for meeting the daily goal (C8). It is kept apart from what cards pay, which is all the ladder counts.
pub const GOAL_XP: u32 = 20;
/// Answers are kept this long; the day's totals stay for good.
pub const KEEP_DAYS: i64 = 90;
/// A card left open pays no more time than this.
const MAX_MS: u32 = 60_000;
const REST_EVERY: u32 = 7;
const MAX_RESTS: u32 = 2;
/// The least cards that win a streak back, and how many days before it works again (C7).
const WIN_BACK: u32 = 20;
const WIN_BACK_EVERY: i64 = 30;
const LONGEST_BREAK: i64 = 30;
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
#[serde(default)]
pub struct DayTotal {
    pub answers: u32,
    /// How many of `answers` are from before the log, so have no XP (069 C9).
    pub old: u32,
    /// Different cards.
    pub cards: u32,
    pub right: u32,
    pub ms: u64,
    /// From cards only.
    pub xp: u32,
    /// From the goal and quests.
    pub bonus: u32,
    pub studied: bool,
    pub goal_met: bool,
    /// Quests paid, so a board picked twice for one day never pays more than three.
    pub quests: u32,
    /// This day's cards brought back a streak that had just ended (C7).
    pub won_back: bool,
}

/// The days a streak sleeps through, both ends included (C6).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Break {
    pub from: Date,
    pub to: Date,
}

/// What the student chose.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Habit {
    /// Cards a day. Missing it never touches the streak (C3).
    pub goal: u32,
    pub breaks: Vec<Break>,
}

impl Default for Habit {
    fn default() -> Habit {
        Habit { goal: 10, breaks: vec![] }
    }
}

impl Habit {
    pub const GOALS: [u32; 4] = [5, 10, 20, 30];

    pub fn set_goal(&mut self, goal: u32) -> Result<(), String> {
        if !Habit::GOALS.contains(&goal) {
            return Err("Pick 5, 10, 20 or 30 cards.".into());
        }
        self.goal = goal;
        Ok(())
    }

    /// Plans a break. It can't start in the past, or it would be a way to undo a miss.
    pub fn take_break(&mut self, from: Date, to: Date, today: Date) -> Result<(), String> {
        if from < today {
            return Err("A break starts today or later.".into());
        }
        if to < from {
            return Err("A break ends on or after the day it starts.".into());
        }
        // One planned break at a time; the ones already begun stay, since the streak rests on them.
        let begun: Vec<Break> = self.breaks.iter().copied().filter(|b| b.from < today).collect();
        // Breaks that touch count as one, or a row of them would keep a streak asleep for good.
        let mut start = from;
        while let Some(b) = begun.iter().find(|b| b.from < start && b.to.add_days(1) >= start) {
            start = b.from;
        }
        if to.days_since(start) >= LONGEST_BREAK {
            return Err("A break is 30 days at most.".into());
        }
        self.breaks = begun;
        self.breaks.push(Break { from, to });
        Ok(())
    }

    fn asleep(&self, day: Date) -> bool {
        self.breaks.iter().any(|b| b.from <= day && day <= b.to)
    }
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
    pub fn add(&mut self, e: &StudyEvent, seen: bool, left: Left, goal: u32) {
        self.answers = self.answers.saturating_add(1);
        self.right = self.right.saturating_add(u32::from(e.rating != Rating::Again));
        self.ms = self.ms.saturating_add(u64::from(e.ms.min(MAX_MS)));
        self.cards = self.cards.saturating_add(u32::from(!seen));
        self.xp = self.xp.max((self.xp.saturating_add(xp(e, seen))).min(XP_CEILING));
        if !self.goal_met && self.cards >= goal {
            self.goal_met = true;
            self.bonus = self.bonus.saturating_add(GOAL_XP);
        }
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

/// All XP so far, the goal's and the quests' too.
pub fn total_xp(days: &Days) -> u64 {
    days.values().map(|t| u64::from(t.xp) + u64::from(t.bonus)).sum()
}

/// The level that much XP makes: level n takes 100 × n² (C10).
pub fn level(xp: u64) -> u32 {
    (xp / 100).isqrt() as u32
}

/// The day an answer counts for (C4). A phone a little behind the last study day (a flight west, a clock set
/// back) counts for that day. One far behind follows its own date, so a clock that was wrong once can't lock
/// the streak. A day with answers that isn't a study day holds nothing: one stray answer under a fast clock
/// must not swallow the days after it.
pub fn day_for(today: Date, days: &Days) -> Date {
    days.range(today.add_days(1)..=today.add_days(SLACK)).rfind(|(_, t)| t.studied).map_or(today, |(d, _)| *d)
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
/// rest days for all of it (C5): one to start with, one more every seven study days, two at most. Days in a
/// break aren't missed (C6).
pub fn streak(days: &Days, habit: &Habit, today: Date) -> Streak {
    walk(days, habit, today, |_, _| {})
}

/// How long the streak was on each study day up to `today`, oldest first.
pub fn streak_by_day(days: &Days, habit: &Habit, today: Date) -> Vec<(Date, u32)> {
    let mut out = vec![];
    walk(days, habit, today, |day, n| out.push((day, n)));
    out
}

fn walk(days: &Days, habit: &Habit, today: Date, mut on_day: impl FnMut(Date, u32)) -> Streak {
    let today = day_for(today, days);
    let fresh = || Streak { rests: 1, ..Default::default() };
    let mut s = fresh();
    let mut last: Option<Date> = None;
    // Covers the days between two dates, or says the streak is over.
    let cover = |s: &mut Streak, from: Date, to: Date| {
        // A gap this long is over whatever the breaks are, and a stray date can't make it a long walk.
        if to.days_since(from) > 400 {
            return false;
        }
        let missed: Vec<Date> = (1..to.days_since(from)).map(|n| from.add_days(n)).filter(|d| !habit.asleep(*d)).collect();
        let enough = missed.len() <= s.rests as usize;
        if enough {
            s.rests -= missed.len() as u32;
            s.rested.extend(missed);
        }
        enough
    };
    for (&day, total) in days.iter().filter(|(d, t)| t.studied && **d <= today) {
        if last.is_some_and(|l| !cover(&mut s, l, day)) {
            if total.won_back {
                s.rests = 0;
            } else {
                s = fresh();
            }
        }
        s.days += 1;
        if s.days % REST_EVERY == 0 {
            s.rests = (s.rests + 1).min(MAX_RESTS);
        }
        on_day(day, s.days);
        last = Some(day);
    }
    match last {
        Some(l) if l == today => s.today = true,
        Some(l) if !cover(&mut s, l, today) => s = fresh(),
        _ => {}
    }
    s
}

/// Whether `cards` answered today bring back a streak that ended just now (C7): it was alive yesterday, and
/// none was won back in the last 30 days.
pub fn wins_back(days: &Days, habit: &Habit, today: Date, cards: u32) -> bool {
    if cards < WIN_BACK.max(habit.goal * 2) || days.iter().any(|(d, t)| t.won_back && today.days_since(*d) < WIN_BACK_EVERY) {
        return false;
    }
    let before: Days = days.iter().filter(|(d, _)| **d < today).map(|(d, t)| (*d, t.clone())).collect();
    streak(&before, habit, today.add_days(-1)).days > 0 && streak(&before, habit, today).days == 0
}

/// The deck to practise when nothing is due.
pub fn to_practise(decks: &[Deck]) -> Option<String> {
    decks.iter().filter(|d| !d.cards.is_empty()).max_by_key(|d| d.cards.len()).map(|d| d.id.clone())
}

/// What today adds up to so far.
pub fn so_far(days: &Days, today: Date) -> DayTotal {
    days.get(&day_for(today, days)).cloned().unwrap_or_default()
}

/// Answers on each of the seven days ending `today`, oldest first.
pub fn week(days: &Days, today: Date) -> [u32; 7] {
    let today = day_for(today, days);
    std::array::from_fn(|i| days.get(&today.add_days(i as i64 - 6)).map_or(0, |t| t.answers))
}

/// The study days behind the stats kept before this log: every day of the streak, whatever its count was, so
/// an update or an old backup never loses one. Older reviews were only a total: they go on one day before all
/// of these that isn't a study day and has no cards.
pub fn from_stats(s: &Stats) -> Days {
    let mut days = Days::new();
    let mut put = |day: Date, answers: u32| {
        let t = days.entry(day).or_default();
        let answers = t.answers.max(answers);
        *t = DayTotal { answers, old: answers, cards: answers, studied: true, ..Default::default() };
    };
    for &(day, n) in s.days.iter().filter(|(_, n)| *n > 0) {
        put(day, n);
    }
    if let Some(last) = s.last_day {
        put(last, s.reviews_today);
        // A hand-edited backup can claim any streak; ten years is plenty.
        for day in (1..s.streak.min(3650)).map(|i| last.add_days(-i64::from(i))).take_while(|d| d.y >= 1) {
            put(day, 0);
        }
        let older = s.total_reviews.saturating_sub(days.values().fold(0, |n, t| n.saturating_add(t.answers)));
        let first = days.keys().next().map_or(last, |d| *d).min(last.add_days(-13));
        if older > 0 {
            days.insert(first.add_days(-1), DayTotal { answers: older, old: older, ..Default::default() });
        }
    }
    days
}

/// The stats an older app reads from a backup.
pub fn to_stats(days: &Days, habit: &Habit) -> Stats {
    let Some((&last, t)) = days.iter().rfind(|(_, t)| t.studied) else { return Stats::default() };
    let recent = days.iter().filter(|(d, _)| last.days_since(**d) < 14).map(|(d, t)| (*d, t.answers)).collect();
    Stats {
        streak: streak(days, habit, last).days,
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

    /// The streak with the usual goal and no breaks.
    fn streak(days: &Days, today: Date) -> Streak {
        super::streak(days, &Habit::default(), today)
    }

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
            t.add(&practice(c), false, Left { due: 0, cards: 40 }, 10);
        }
        assert!(!t.studied);
        assert_eq!(t.to_go(Left { due: 0, cards: 40 }), 1);
        t.add(&practice("4"), true, Left { due: 0, cards: 40 }, 10);
        assert!(!t.studied, "the same card again isn't a fifth card");
        t.add(&practice("5"), false, Left { due: 0, cards: 40 }, 10);
        assert!(t.studied);
        assert_eq!((t.answers, t.cards), (6, 5));
    }

    #[test]
    fn c2_finishing_everything_due_makes_a_study_day() {
        let mut t = DayTotal::default();
        t.add(&ev("1", Kind::Due, Face::Type, Rating::Good), false, Left { due: 1, cards: 40 }, 10);
        assert!(!t.studied);
        assert_eq!(t.to_go(Left { due: 1, cards: 40 }), 1, "one due card is less than four more");
        t.add(&ev("2", Kind::Due, Face::Type, Rating::Again), false, Left { due: 0, cards: 40 }, 10);
        assert!(t.studied, "a miss counts as an answer");
    }

    #[test]
    fn c2_a_student_with_three_cards_needs_all_three() {
        let few = Left { due: 0, cards: 3 };
        let mut t = DayTotal::default();
        t.add(&practice("1"), false, few, 10);
        t.add(&practice("2"), false, few, 10);
        assert_eq!((t.studied, t.to_go(few)), (false, 1));
        t.add(&practice("3"), false, few, 10);
        assert!(t.studied);
        assert_eq!(DayTotal::default().to_go(Left { due: 0, cards: 0 }), 0, "no cards, nothing to ask for");
    }

    #[test]
    fn c4_the_streak_is_the_same_whatever_the_clock_does() {
        let days = on(1..=6);
        assert_eq!(streak(&days, d(6)).days, 6);
        assert_eq!(streak(&days, d(5)).days, 6, "a flight west or a clock a day back changes nothing");
        assert_eq!((day_for(d(5), &days), day_for(d(4), &days)), (d(6), d(6)));
        assert_eq!(day_for(d(3), &on([6])), d(3), "far behind follows the phone");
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
            t.add(&ev(&i.to_string(), Kind::Due, Face::Type, Rating::Good), false, MANY, 10);
        }
        assert_eq!((t.xp, t.cards), (400, 60));
    }

    #[test]
    fn c1_a_card_left_open_counts_a_minute() {
        let mut t = DayTotal::default();
        t.add(&StudyEvent { ms: 3_600_000, ..practice("1") }, false, MANY, 10);
        assert_eq!(t.ms, 60_000);
    }

    #[test]
    fn c23_an_update_keeps_the_whole_streak() {
        let old = Stats { streak: 60, last_day: Some(d(60)), reviews_today: 2, total_reviews: 900, days: vec![(d(58), 12), (d(59), 1), (d(60), 2)] };
        let days = from_stats(&old);
        assert_eq!(streak(&days, d(60)).days, 60);
        assert_eq!(streak(&days, d(61)).days, 60);
        assert_eq!(week(&days, d(60)), [0, 0, 0, 0, 12, 1, 2]);
        let back = to_stats(&days, &Habit::default());
        assert_eq!((back.streak, back.total_reviews), (60, 900), "an older app reads the same streak and total");
        assert_eq!((days[&d(0)].answers, days[&d(0)].cards, days[&d(0)].studied), (885, 0, false), "older reviews are kept, on no study day");
        let short = Stats { streak: 1, days: vec![(d(60), 2)], ..old };
        assert_eq!(week(&from_stats(&short), d(60)), [0, 0, 0, 0, 0, 0, 2], "and never show in the week");
        assert_eq!(from_stats(&Stats::default()), Days::new());
        let forged = Stats { streak: u32::MAX, last_day: Some(d(1)), ..Default::default() };
        assert_eq!(from_stats(&forged).len(), 3650);
    }

    #[test]
    fn c10_levels_take_a_hundred_times_n_squared() {
        assert_eq!([0, 99, 100, 399, 400, 899, 900, 10_000, 1_000_000].map(level), [0, 0, 1, 1, 2, 2, 3, 10, 100]);
        assert!((0..50_000).map(level).is_sorted(), "more XP is never a lower level");
    }

    #[test]
    fn week_counts_every_answer_and_shows_gaps_as_zero() {
        assert_eq!(week(&on([1, 3]), d(3)), [0, 0, 0, 0, 5, 0, 5]);
        assert_eq!(week(&on([3]), d(9)), [5, 0, 0, 0, 0, 0, 0]);
    }

    #[test]
    fn c3_the_goal_pays_once_and_is_apart_from_the_streak() {
        let mut t = DayTotal::default();
        for i in 0..12 {
            t.add(&practice(&i.to_string()), false, MANY, 10);
        }
        assert_eq!((t.goal_met, t.bonus, t.xp), (true, 20, 24), "what cards pay stays apart, for the ladder");
        let mut h = Habit::default();
        assert_eq!(h.goal, 10);
        assert!(h.set_goal(20).is_ok() && h.set_goal(7).is_err());
        assert_eq!(h.goal, 20);
        // A goal of 30 met by nobody still leaves a study day.
        let mut t = DayTotal::default();
        for i in 0..5 {
            t.add(&practice(&i.to_string()), false, MANY, 30);
        }
        assert_eq!((t.studied, t.goal_met), (true, false));
    }

    #[test]
    fn c6_a_streak_sleeps_through_a_break() {
        let mut h = Habit::default();
        h.take_break(d(6), d(25), d(5)).unwrap();
        let days = on((1..=5).chain([26]));
        let s = super::streak(&days, &h, d(26));
        assert_eq!((s.days, s.rests, s.rested.len()), (6, 1, 0), "no rest day is spent");
        assert_eq!(super::streak(&on(1..=5), &h, d(20)).days, 5, "it shows as it was during the break");
        assert_eq!(super::streak(&on(1..=5), &h, d(27)).days, 5, "one miss after it, and that is rested");
        assert_eq!(super::streak(&on(1..=5), &h, d(28)).days, 0);
        assert_eq!(super::streak(&on(1..=12), &h, d(12)).days, 12, "studying in a break still counts");
    }

    #[test]
    fn c6_a_break_cannot_undo_a_miss() {
        let mut h = Habit::default();
        assert!(h.take_break(d(4), d(9), d(5)).is_err());
        assert!(h.take_break(d(9), d(8), d(5)).is_err());
        assert!(h.take_break(d(5), d(35), d(5)).is_err());
        h.take_break(d(5), d(34), d(5)).unwrap();
        h.take_break(d(40), d(41), d(36)).unwrap();
        h.take_break(d(50), d(51), d(37)).unwrap();
        assert_eq!(h.breaks, [Break { from: d(5), to: d(34) }, Break { from: d(50), to: d(51) }], "a planned one is replaced, a past one stays");
    }

    #[test]
    fn c7_twenty_cards_win_a_streak_back_the_day_after_it_ends() {
        let h = Habit::default();
        let days = on(1..=3);
        // One rest day: day 4 is rested, day 5 is the miss that ends it, so day 6 is the day to win it back.
        assert!(!wins_back(&days, &h, d(5), 20), "still alive, nothing to win");
        assert!(!wins_back(&days, &h, d(6), 19));
        assert!(wins_back(&days, &h, d(6), 20));
        assert!(!wins_back(&days, &h, d(7), 20), "a day too late");
        assert!(!wins_back(&days, &Habit { goal: 20, ..h.clone() }, d(6), 39), "twice the goal when that is more");
        assert!(wins_back(&days, &Habit { goal: 20, ..h.clone() }, d(6), 40));
        assert!(!wins_back(&Days::new(), &h, d(6), 20));

        let mut won = days.clone();
        won.insert(d(6), DayTotal { studied: true, won_back: true, ..Default::default() });
        assert_eq!((streak(&won, d(6)).days, streak(&won, d(6)).rests), (4, 0));
        assert!(!wins_back(&won, &h, d(8), 20), "once in 30 days");
        won.insert(d(34), DayTotal { studied: true, ..Default::default() });
        assert!(wins_back(&won, &h, d(37), 20));
    }

    #[test]
    fn c4_a_stray_answer_under_a_fast_clock_costs_nothing() {
        let mut days = on(1..=5);
        // The clock ran two days ahead for one practice answer: a row, but no study day.
        days.insert(d(7), DayTotal { answers: 1, cards: 1, ..Default::default() });
        assert_eq!(streak(&days, d(5)).days, 5);
        assert_eq!(so_far(&days, d(6)).answers, 0, "day 6 is its own day");
        for n in [6, 7, 8] {
            days.insert(d(n), DayTotal { studied: true, answers: 5, ..Default::default() });
            assert_eq!(streak(&days, d(n)).days, n as u32);
        }
        // A date a year ahead doesn't switch the two days of slack off.
        days.insert(d(400), DayTotal { studied: true, ..Default::default() });
        assert_eq!(streak(&days, d(7)).days, 8);
    }

    #[test]
    fn c23_stats_from_the_first_year_stop_at_year_one() {
        let forged = Stats { streak: 400, last_day: Some(Date::new(1, 1, 5)), ..Default::default() };
        assert_eq!(from_stats(&forged).keys().next(), Some(&Date::new(1, 1, 1)));
    }

    #[test]
    fn c6_breaks_cannot_be_joined_into_a_longer_one() {
        let mut h = Habit::default();
        h.take_break(d(5), d(34), d(5)).unwrap();
        assert!(h.take_break(d(6), d(35), d(6)).is_err(), "one that runs into another counts with it");
        assert!(h.take_break(d(35), d(36), d(20)).is_err(), "so does one that starts the day after");
        assert!(h.take_break(d(36), d(65), d(20)).is_ok());
    }
}
