//! The student card (spec 069): what Fame adds up to, how an item is got, and what the card says. Pure. Fame
//! is worked out from the study days every time, so spending it can't touch XP or the streak. Items for a
//! season tier or a supporter key come with the server.

use crate::study_log::{level, streak, streak_by_day, total_xp, Days, Habit};
use crate::today::Date;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};
use std::sync::LazyLock;

/// XP for one Fame (C7).
const XP_PER_FAME: u64 = 10;
/// A review from before the study log pays as a flashcard that was due, up to this much Fame in all (C9).
const PAST_XP: u64 = 6;
const PAST_MOST: u64 = 1_000;
/// Study days in a row, and the Fame they pay once a term (C7).
const STREAKS: [(u32, u32); 3] = [(7, 20), (30, 100), (100, 300)];
const STICKERS: usize = 5;
const NICK: usize = 20;
const LINE: usize = 40;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Frame,
    Background,
    Material,
    Sticker,
    Title,
    Flame,
    Pose,
}

/// Something reached once, ever.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Mark {
    Level(u32),
    Streak(u32),
    ExamRuns(u32),
    /// Right answers in all.
    Right(u32),
}

/// Every mark on the card's page, in the order it shows them (C28).
pub const MARKS: [Mark; 12] = [
    Mark::Streak(7),
    Mark::Streak(30),
    Mark::Streak(100),
    Mark::Right(100),
    Mark::Right(500),
    Mark::Right(2_000),
    Mark::ExamRuns(1),
    Mark::ExamRuns(3),
    Mark::ExamRuns(10),
    Mark::Level(5),
    Mark::Level(10),
    Mark::Level(20),
];

/// The one way to get an item (C12).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Get {
    Price(u32),
    Mark(Mark),
}

/// Days of the year an item can be got on, as (month, day), both included. It may run past the new year, and
/// neither end is February 29.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Season {
    pub from: (u8, u8),
    pub to: (u8, u8),
}

impl Season {
    /// The last day to get it, when it is on.
    pub fn last_day(&self, today: Date) -> Option<Date> {
        let now = (today.m, today.d);
        let on = if self.from <= self.to { self.from <= now && now <= self.to } else { self.from <= now || now <= self.to };
        on.then(|| Date::new(today.y + i32::from(now > self.to), self.to.0, self.to.1))
    }

    /// The next day it starts.
    pub fn next(&self, today: Date) -> Date {
        Date::new(today.y + i32::from((today.m, today.d) >= self.from), self.from.0, self.from.1)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Item {
    pub id: &'static str,
    pub kind: Kind,
    pub get: Get,
    pub season: Option<Season>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Owned {
    pub item: String,
    /// What it cost that day. 0 for a mark.
    pub price: u32,
    pub day: Date,
}

/// The card as the student made it. There is no place here for a student number, a birthdate or a grade (C4).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Card {
    pub nick: String,
    pub avatar: String,
    /// Off until the student adds them (C3).
    pub campus: Option<String>,
    pub program: Option<String>,
    pub year: Option<String>,
    /// Item ids, in the order they were put on.
    pub wearing: Vec<String>,
    pub owned: Vec<Owned>,
    /// Unix seconds of the last change to what it says or wears.
    pub edited: i64,
}

/// What the student has done, for prices and marks.
#[derive(Debug, Clone, Copy)]
pub struct Facts<'a> {
    pub days: &'a Days,
    pub habit: &'a Habit,
    /// Exam runs finished (067 C9).
    pub exam_runs: u32,
    pub today: Date,
}

/// Why an item can't be got now.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Why {
    Owned,
    /// How much more Fame, and about how many days that is. `None` without any study lately.
    Short { fame: u32, days: Option<u32> },
    Reach(Mark),
    /// Out of season until this day.
    Back(Date),
}

/// The half of the school year a day is in: August to January, or February to July.
// ponytail: the same halves for every school. 072's season dates replace them once there is a server.
fn term(day: Date) -> (i32, bool) {
    match day.m {
        1 => (day.y - 1, true),
        2..=7 => (day.y, false),
        _ => (day.y, true),
    }
}

/// Fame earned in all (C7, C9).
///
/// A streak mark pays on the day the streak gets there, once a term. A streak carried into a new term pays
/// again once that many of its days are in the term, so keeping one is never worth less than starting over.
pub fn earned(f: &Facts) -> u32 {
    let past: u64 = f.days.values().map(|t| u64::from(t.old)).sum();
    let mut fame = total_xp(f.days) / XP_PER_FAME + (past * PAST_XP / XP_PER_FAME).min(PAST_MOST);
    let mut paid = BTreeSet::new();
    let (mut now, mut in_term) = (None, 0);
    for (day, streak) in streak_by_day(f.days, f.habit, f.today) {
        let term = term(day);
        in_term = if now == Some(term) { in_term + 1 } else { 1 };
        now = Some(term);
        for (at, pays) in STREAKS {
            if (streak == at || streak.min(in_term) == at) && paid.insert((term, at)) {
                fame += u64::from(pays);
            }
        }
    }
    u32::try_from(fame).unwrap_or(u32::MAX)
}

impl Facts<'_> {
    pub fn reached(&self, mark: Mark) -> bool {
        match mark {
            Mark::Level(n) => level(total_xp(self.days)) >= n,
            Mark::Streak(n) => streak_by_day(self.days, self.habit, self.today).iter().any(|(_, s)| *s >= n),
            Mark::ExamRuns(n) => self.exam_runs >= n,
            Mark::Right(n) => self.right() >= n,
        }
    }

    /// How far along a mark is (C27). A streak counts from the one going on now, because that is the one that
    /// can still get there. A mark once reached stays full.
    pub fn progress(&self, mark: Mark) -> u32 {
        let (all, now) = match mark {
            Mark::Level(n) => (n, level(total_xp(self.days))),
            Mark::Streak(n) => (n, streak(self.days, self.habit, self.today).days),
            Mark::ExamRuns(n) => (n, self.exam_runs),
            Mark::Right(n) => (n, self.right()),
        };
        if self.reached(mark) { all } else { now }
    }

    /// Right answers in all, from the days' totals because single answers aren't kept for good. A day adds no
    /// more than its different cards, so one card over and over doesn't count (C28).
    fn right(&self) -> u32 {
        self.days.values().fold(0, |n, t| n.saturating_add(t.right.min(t.cards)))
    }

    /// About how many days `fame` more takes, at the pace of the last four weeks.
    fn days_for(&self, fame: u32) -> Option<u32> {
        let lately = self.days.range(self.today.add_days(-27)..=self.today).map(|(_, t)| u64::from(t.xp) + u64::from(t.bonus)).sum::<u64>();
        (lately > 0).then(|| u32::try_from((u64::from(fame) * XP_PER_FAME * 28).div_ceil(lately)).unwrap_or(u32::MAX))
    }
}

/// Text for a card other people see: one line, nothing invisible, and never a student number (C4). The nine
/// digits are enough to know one by, so any nine written like that are refused.
fn line(text: &str, most: usize) -> Result<String, String> {
    static NUMBER: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\d{4}[\W_]*\d{5}").unwrap());
    // Characters that show as nothing or as a blank, or turn the text around.
    let hidden = |c: char| c.is_control() || matches!(c, '\u{ad}' | '\u{115f}' | '\u{1160}' | '\u{2800}' | '\u{3164}' | '\u{ffa0}' | '\u{200b}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2060}'..='\u{2069}' | '\u{feff}');
    let text: String = text.chars().map(|c| if c.is_whitespace() { ' ' } else { c }).filter(|c| !hidden(*c)).collect();
    let text = text.split(' ').filter(|w| !w.is_empty()).collect::<Vec<_>>().join(" ");
    if NUMBER.is_match(&text) {
        return Err("Leave your student number off the card, and other long numbers. Other people see it.".into());
    }
    Ok(text.chars().take(most).collect::<String>().trim_end().to_string())
}

impl Card {
    /// Changes what the card says. An empty campus, program or year takes that line off.
    pub fn write(&mut self, nick: &str, campus: &str, program: &str, year: &str, now: i64) -> Result<(), String> {
        let some = |text: &str| line(text, LINE).map(|t| (!t.is_empty()).then_some(t));
        let (nick, campus, program, year) = (line(nick, NICK)?, some(campus)?, some(program)?, some(year)?);
        *self = Card { nick, campus, program, year, ..std::mem::take(self) };
        self.touch(now);
        Ok(())
    }

    /// The last change wins on two phones, so a later one is always later, even after a clock that was fast.
    fn touch(&mut self, now: i64) {
        self.edited = now.max(self.edited.saturating_add(1));
    }

    fn owns(&self, item: &str) -> bool {
        self.owned.iter().any(|o| o.item == item)
    }

    /// Fame left to spend. An item the app no longer has gives its Fame back, and it is never below zero (C18).
    pub fn balance(&self, items: &[Item], f: &Facts) -> u32 {
        let spent = self.owned.iter().filter(|o| items.iter().any(|i| i.id == o.item)).fold(0u32, |n, o| n.saturating_add(o.price));
        earned(f).saturating_sub(spent)
    }

    pub fn can_get(&self, item: &Item, items: &[Item], f: &Facts) -> Result<(), Why> {
        if self.owns(item.id) {
            return Err(Why::Owned);
        }
        if let Some(s) = item.season.filter(|s| s.last_day(f.today).is_none()) {
            return Err(Why::Back(s.next(f.today)));
        }
        match item.get {
            Get::Mark(m) if !f.reached(m) => Err(Why::Reach(m)),
            Get::Price(p) if p > self.balance(items, f) => {
                let fame = p - self.balance(items, f);
                Err(Why::Short { fame, days: f.days_for(fame) })
            }
            _ => Ok(()),
        }
    }

    /// Gets the item for good.
    pub fn get(&mut self, item: &Item, items: &[Item], f: &Facts) -> Result<(), Why> {
        self.can_get(item, items, f)?;
        let price = if let Get::Price(p) = item.get { p } else { 0 };
        self.owned.push(Owned { item: item.id.into(), price, day: f.today });
        Ok(())
    }

    /// Puts an owned item on, in place of the one of its kind. The sixth sticker replaces the first (C11).
    pub fn wear(&mut self, item: &Item, items: &[Item], now: i64) {
        if !self.owns(item.id) {
            return;
        }
        self.wearing.retain(|id| id != item.id);
        self.wearing.push(item.id.into());
        let on: Vec<&str> = self.worn(items).iter().map(|i| i.id).collect();
        // One this version doesn't have stays, for the version that does.
        self.wearing.retain(|id| on.contains(&id.as_str()) || !items.iter().any(|i| i.id == id));
        self.touch(now);
    }

    pub fn take_off(&mut self, item: &str, now: i64) {
        self.wearing.retain(|id| id != item);
        self.touch(now);
    }

    /// What the card shows: worn items that are owned and that this app has, the last ones put on, one of each
    /// kind and five stickers.
    pub fn worn<'a>(&self, items: &'a [Item]) -> Vec<&'a Item> {
        let mut out: Vec<&Item> = vec![];
        for item in self.wearing.iter().rev().filter(|id| self.owns(id)).filter_map(|id| items.iter().find(|i| i.id == *id)) {
            let room = if item.kind == Kind::Sticker { STICKERS } else { 1 };
            if out.iter().filter(|i| i.kind == item.kind).count() < room && !out.contains(&item) {
                out.push(item);
            }
        }
        out.reverse();
        out
    }
}

/// One card from two phones (C18): everything owned on either, and the look changed last. The order of the
/// two doesn't matter.
pub fn merge(a: Card, b: Card) -> Card {
    let mut owned: BTreeMap<String, Owned> = BTreeMap::new();
    for o in a.owned.iter().chain(&b.owned) {
        // Got on both phones: paid once, the lower price.
        owned.entry(o.item.clone()).and_modify(|x| if (o.price, o.day) < (x.price, x.day) { *x = o.clone() }).or_insert_with(|| o.clone());
    }
    let tie = |c: &Card| (c.edited, serde_json::to_string(&(&c.nick, &c.avatar, &c.campus, &c.program, &c.year, &c.wearing)).unwrap_or_default());
    let look = if tie(&a) >= tie(&b) { a } else { b };
    let mut owned: Vec<Owned> = owned.into_values().collect();
    owned.sort_by(|x, y| (x.day, &x.item).cmp(&(y.day, &y.item)));
    Card { owned, ..look }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::study_log::{from_stats, DayTotal};
    use crate::study::Stats;

    const PASKO: Season = Season { from: (12, 1), to: (1, 6) };
    const FINALS: Season = Season { from: (1, 10), to: (1, 31) };
    const fn item(id: &'static str, kind: Kind, get: Get, season: Option<Season>) -> Item {
        Item { id, kind, get, season }
    }
    const ITEMS: &[Item] = &[
        item("plain", Kind::Frame, Get::Price(50), None),
        item("gold", Kind::Frame, Get::Mark(Mark::Streak(30)), None),
        item("parol", Kind::Background, Get::Price(80), Some(PASKO)),
        item("s1", Kind::Sticker, Get::Price(1), None),
        item("s2", Kind::Sticker, Get::Price(1), None),
        item("s3", Kind::Sticker, Get::Price(1), None),
        item("s4", Kind::Sticker, Get::Price(1), None),
        item("s5", Kind::Sticker, Get::Price(1), None),
        item("s6", Kind::Sticker, Get::Price(1), None),
    ];
    fn it(id: &str) -> &'static Item {
        ITEMS.iter().find(|i| i.id == id).unwrap()
    }
    fn on(y: i32, m: u8, d: u8) -> Date {
        Date::new(y, m, d)
    }
    /// `n` study days in a row from `from`, each paying `xp`.
    fn run(from: Date, n: i64, xp: u32) -> Days {
        (0..n).map(|i| (from.add_days(i), DayTotal { answers: 5, cards: 5, xp, studied: true, ..Default::default() })).collect()
    }
    fn fame(days: &Days, today: Date) -> u32 {
        earned(&facts(days, today))
    }
    fn facts(days: &Days, today: Date) -> Facts<'_> {
        static HABIT: Habit = Habit { goal: 10, breaks: vec![] };
        Facts { days, habit: &HABIT, exam_runs: 0, today }
    }

    #[test]
    fn c7_ten_xp_is_one_fame_and_the_goal_counts() {
        let mut days = run(on(2026, 9, 1), 3, 65);
        days.get_mut(&on(2026, 9, 2)).unwrap().bonus = 20;
        assert_eq!(fame(&days, on(2026, 9, 3)), 21, "215 XP");
        assert_eq!(fame(&Days::new(), on(2026, 9, 3)), 0);
    }

    #[test]
    fn c7_a_streak_mark_pays_once_a_term() {
        let start = on(2026, 9, 1);
        // One XP a day keeps what the cards pay out of the way: under ten XP is no Fame.
        let at = |n| fame(&run(start, n, 1), start.add_days(n - 1)) - n as u32 / 10;
        assert_eq!([6, 7, 29, 30, 99, 100, 120].map(at), [0, 20, 20, 120, 120, 420, 420]);
        let mut twice = run(start, 8, 1);
        twice.extend(run(on(2026, 10, 1), 8, 1));
        assert_eq!(fame(&twice, on(2026, 10, 8)), 21, "a second seven-day streak in the same term pays nothing more");
        twice.extend(run(on(2027, 2, 3), 7, 1));
        assert_eq!(fame(&twice, on(2027, 2, 9)), 42, "and in the next term it pays again");
    }

    #[test]
    fn c7_a_streak_kept_into_a_new_term_pays_as_much_as_a_new_one() {
        // 40 days in the first term, then on through the second.
        let days = run(on(2026, 12, 23), 80, 1);
        let at = |y, m, d| fame(&days.range(..=on(y, m, d)).map(|(d, t)| (*d, t.clone())).collect(), on(y, m, d));
        assert_eq!(at(2027, 1, 31), 120 + 4);
        assert_eq!(at(2027, 2, 6), 120 + 4, "nothing on the first days of the term");
        assert_eq!(at(2027, 2, 7), 140 + 4);
        assert_eq!(at(2027, 3, 2), 240 + 7);
        // Six days before the term, so it reaches seven on the first day of it.
        let late = run(on(2027, 1, 26), 14, 1);
        assert_eq!(fame(&late.range(..=on(2027, 2, 1)).map(|(d, t)| (*d, t.clone())).collect(), on(2027, 2, 1)), 20, "paid that day");
        assert_eq!(fame(&late, on(2027, 2, 8)), 21, "reaching it pays, and seven days later it doesn't again");
    }

    #[test]
    fn c9_study_from_before_the_log_pays_once() {
        let old = Stats { streak: 40, last_day: Some(on(2026, 12, 20)), reviews_today: 10, total_reviews: 900, days: vec![(on(2026, 12, 19), 20), (on(2026, 12, 20), 10)] };
        let mut days = from_stats(&old);
        assert_eq!(fame(&days, on(2026, 12, 20)), 540 + 120, "900 reviews, and marks at 7 and 30 days");
        let same_day = days.get_mut(&on(2026, 12, 20)).unwrap();
        (same_day.answers, same_day.xp) = (11, 10);
        assert_eq!(fame(&days, on(2026, 12, 20)), 541 + 120, "studying again on the day of the update adds to it");
        (days.get_mut(&on(2026, 12, 20)).unwrap()).xp = 0;
        days.extend(run(on(2026, 12, 21), 1, 30));
        assert_eq!(fame(&days, on(2026, 12, 21)), 543 + 120, "then only what is new");
        let forged = Stats { total_reviews: u32::MAX, ..old };
        assert_eq!(fame(&from_stats(&forged), on(2026, 12, 20)), 1_120);
    }

    #[test]
    fn c8_c12_buying_spends_fame_and_nothing_else() {
        let days = run(on(2026, 9, 1), 5, 120);
        let f = facts(&days, on(2026, 9, 5));
        let mut card = Card::default();
        assert_eq!(card.balance(ITEMS, &f), 60);
        card.get(it("plain"), ITEMS, &f).unwrap();
        assert_eq!((card.balance(ITEMS, &f), earned(&f), total_xp(&days)), (10, 60, 600));
        assert_eq!(card.get(it("plain"), ITEMS, &f), Err(Why::Owned));
        assert_eq!(card.get(it("gold"), ITEMS, &f), Err(Why::Reach(Mark::Streak(30))));
        assert_eq!(card.owned.len(), 1, "a refused item isn't kept");
        assert_eq!(card.balance(&[], &f), 60, "an item the app dropped gives its Fame back");
    }

    #[test]
    fn c12_a_mark_reached_once_stays_reached() {
        let mut days = run(on(2026, 9, 1), 30, 20);
        days.extend(run(on(2026, 11, 1), 1, 20));
        let f = facts(&days, on(2026, 11, 1));
        assert!(Card::default().can_get(it("gold"), ITEMS, &f).is_ok(), "the streak ended, the mark didn't");
        assert_eq!((f.reached(Mark::Level(2)), f.reached(Mark::Level(3))), (true, false), "620 XP");
        assert_eq!((f.reached(Mark::ExamRuns(1)), Facts { exam_runs: 1, ..f }.reached(Mark::ExamRuns(1))), (false, true));
    }

    #[test]
    fn c27_c29_progress_is_todays_streak_and_a_mark_once_reached_stays() {
        let days = run(on(2026, 9, 1), 18, 10);
        let f = facts(&days, on(2026, 9, 18));
        assert_eq!([7, 30, 100].map(|n| f.progress(Mark::Streak(n))), [7, 18, 18]);
        let ended = facts(&days, on(2026, 11, 1));
        assert_eq!([7, 30].map(|n| ended.progress(Mark::Streak(n))), [7, 0], "18 days count for nothing towards the next 30");
        assert!(ended.reached(Mark::Streak(7)) && !ended.reached(Mark::Streak(30)));
        assert_eq!((f.progress(Mark::Level(5)), Facts { exam_runs: 2, ..f }.progress(Mark::ExamRuns(3))), (1, 2));
    }

    #[test]
    fn c28_right_answers_count_up_to_the_cards_of_the_day() {
        let day = |right, cards| DayTotal { answers: 40, right, cards, studied: true, ..Default::default() };
        let days: Days = [(on(2026, 9, 1), day(60, 60)), (on(2026, 9, 2), day(40, 39)), (on(2026, 9, 3), DayTotal { old: 900, ..day(0, 900) })].into();
        let f = facts(&days, on(2026, 9, 3));
        assert_eq!((f.progress(Mark::Right(100)), f.reached(Mark::Right(100))), (99, false), "one card twice is one, and old reviews had no marks");
        let days: Days = [(on(2026, 9, 1), day(100, 100))].into();
        let f = facts(&days, on(2026, 12, 1));
        assert_eq!((f.progress(Mark::Right(100)), f.reached(Mark::Right(100)), f.progress(Mark::Right(500))), (100, true, 100));
    }

    #[test]
    fn copy_not_enough_says_how_much_and_how_long() {
        let days = run(on(2026, 9, 1), 4, 70);
        let short = |days: &Days, today| Card::default().can_get(it("plain"), ITEMS, &facts(days, today));
        assert_eq!(short(&days, on(2026, 9, 28)), Err(Why::Short { fame: 22, days: Some(22) }), "280 XP in four weeks is one Fame a day");
        assert_eq!(short(&days, on(2026, 12, 28)), Err(Why::Short { fame: 22, days: None }), "no pace without study");
    }

    #[test]
    fn c14_a_limited_item_has_a_last_day_and_comes_back() {
        assert_eq!([(11, 30), (12, 1), (12, 31)].map(|(m, d)| PASKO.last_day(on(2026, m, d))), [None, Some(on(2027, 1, 6)), Some(on(2027, 1, 6))]);
        assert_eq!([(1, 6), (1, 7)].map(|(m, d)| PASKO.last_day(on(2027, m, d))), [Some(on(2027, 1, 6)), None]);
        assert_eq!([(1, 9), (1, 10), (1, 31), (2, 1)].map(|(m, d)| FINALS.last_day(on(2027, m, d)).is_some()), [false, true, true, false]);
        assert_eq!((PASKO.next(on(2027, 1, 7)), FINALS.next(on(2027, 2, 1)), FINALS.next(on(2027, 1, 9))), (on(2027, 12, 1), on(2028, 1, 10), on(2027, 1, 10)));
        let days = run(on(2026, 11, 20), 20, 120);
        let get = |today| Card::default().can_get(it("parol"), ITEMS, &facts(&days, today));
        assert_eq!((get(on(2026, 11, 30)), get(on(2026, 12, 9)), get(on(2027, 1, 7))), (Err(Why::Back(on(2026, 12, 1))), Ok(()), Err(Why::Back(on(2027, 12, 1)))));
    }

    #[test]
    fn c11_one_of_each_kind_and_five_stickers() {
        let owned = ITEMS.iter().map(|i| Owned { item: i.id.into(), price: 0, day: on(2026, 9, 1) }).collect();
        let mut card = Card { owned, ..Default::default() };
        for id in ["plain", "s1", "s2", "s3", "s4", "s5", "gold", "s6", "s6"] {
            card.wear(it(id), ITEMS, 1);
        }
        assert_eq!(card.wearing, ["s2", "s3", "s4", "s5", "gold", "s6"]);
        let two = Card { wearing: vec!["plain".into(), "gold".into(), "gold".into()], ..card.clone() };
        assert_eq!(two.worn(ITEMS).iter().map(|i| i.id).collect::<Vec<_>>(), ["gold"], "never two frames, whatever was saved");
        card.take_off("gold", 2);
        card.wearing.push("dropped".into());
        assert_eq!(card.worn(ITEMS).len(), 5, "an item the app doesn't have shows as nothing");
        let mut none = Card::default();
        none.wear(it("gold"), ITEMS, 1);
        assert!(none.wearing.is_empty(), "only what is owned");
    }

    #[test]
    fn c3_c4_the_card_says_what_was_typed_but_never_a_student_number() {
        let mut card = Card::default();
        card.write("  Isko\n\u{202e}ng   Bayan ", "Sta. Mesa", "", "2nd year", 5).unwrap();
        assert_eq!((card.nick.as_str(), card.campus.as_deref(), card.program.as_deref(), card.year.as_deref()), ("Isko ng Bayan", Some("Sta. Mesa"), None, Some("2nd year")));
        for number in ["2026-00000-MN-0", "me 202600000mn0", "2026 - 00000 - mn - 0", "2026-0\u{200b}0000-MN-0", "2026-00000", "2026_00000_MN_0", "2026-00000-M N-0", "2026-00\u{ad}000"] {
            assert!(card.write("Isko", "", number, "", 6).is_err(), "{number}");
            assert!(card.write(number, "", "", "", 6).is_err(), "{number}");
        }
        assert_eq!((card.nick.as_str(), card.edited), ("Isko ng Bayan", 5), "a refused edit changes nothing");
        card.write(&"ñ".repeat(50), "", "", "SY 2026-2027", 2).unwrap();
        assert_eq!((card.nick.chars().count(), card.campus.clone(), card.year.as_deref()), (20, None, Some("SY 2026-2027")));
        assert_eq!(card.edited, 6, "a change made after the clock was set back is still the later one");
        card.write("\u{3164}\u{2800}", "", "", "", 8).unwrap();
        assert_eq!(card.nick, "", "a blank that looks like a name is no name");
        let json = serde_json::to_value(&card).unwrap();
        let fields: Vec<&str> = json.as_object().unwrap().keys().map(String::as_str).collect();
        assert_eq!(fields, ["avatar", "campus", "edited", "nick", "owned", "program", "wearing", "year"], "a new line on the card is added here on purpose");
    }

    #[test]
    fn c18_two_phones_keep_everything_owned() {
        let own = |item: &str, price, d| Owned { item: item.into(), price, day: on(2026, 9, d) };
        let a = Card { nick: "A".into(), owned: vec![own("plain", 50, 3), own("s1", 1, 1)], edited: 5, ..Default::default() };
        let b = Card { nick: "B".into(), owned: vec![own("parol", 80, 2), own("plain", 40, 4)], edited: 9, ..Default::default() };
        let m = merge(a.clone(), b.clone());
        assert_eq!(m.owned, [own("s1", 1, 1), own("parol", 80, 2), own("plain", 40, 4)]);
        assert_eq!((m.nick.as_str(), merge(b.clone(), a.clone()) == m, merge(m.clone(), m.clone()) == m, merge(m.clone(), a.clone()) == m), ("B", true, true, true));
        let same_time = Card { edited: 9, ..a };
        assert_eq!(merge(same_time.clone(), b.clone()), merge(b, same_time));
        let days = run(on(2026, 9, 1), 5, 120);
        assert_eq!(m.balance(ITEMS, &facts(&days, on(2026, 9, 5))), 0, "121 spent of 60: the items stay");
    }
}
