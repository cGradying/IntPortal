//! An exam as a countdown with a plan (spec 067): how much of its cards the student should still know that
//! day, and which to answer today. Pure: nothing here is stored but the runs, and FSRS stays in charge of
//! when a card is due. A run only brings cards forward.

use crate::deadline::{local_parts, Deadline, Due};
use crate::mabini::MabiniData;
use crate::store::Snapshot;
use crate::study::{recall, review, Card, Deck, Memory, Rating};
use crate::study_log::StudyEvent;
use crate::syllabus::Kind;
use crate::today::{Date, Moment};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet, HashSet};

/// An exam this many days ahead can have a plan (C1).
pub const OFFER_DAYS: i64 = 21;
/// The most cards all runs together ask for in a day (C7).
pub const DAY_CAP: usize = 60;
/// With fewer cards than this, a share says nothing (C3).
const ENOUGH: usize = 10;
/// A card holds until the exam when the student should still know it with this chance. FSRS plans for the same.
const HOLDS: f64 = 0.9;
/// "How did it go?" from this minute of the exam day, and for how many days (C9).
const ASK_AT: u16 = 18 * 60;
const ASK_DAYS: i64 = 7;
const WEAK: usize = 5;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ExamRun {
    /// The deadline it is for (`Deadline::id`).
    pub deadline: String,
    pub date: Date,
    /// Deck ids.
    pub decks: Vec<String>,
    /// How it went. The run is over once this is set.
    #[serde(default)]
    pub after: Option<After>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Went {
    Well,
    Okay,
    Badly,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct After {
    pub went: Went,
    /// As the student typed it.
    #[serde(default)]
    pub score: Option<String>,
}

/// An exam or quiz that could have a run.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Offer {
    pub deadline: String,
    /// The subject's decks. Empty: offer to make one.
    pub decks: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize)]
pub struct CardRef {
    pub deck: String,
    pub card: String,
}

/// One run, today.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct RunToday {
    pub deadline: String,
    pub date: Date,
    /// 0 on the exam day.
    pub days: i64,
    /// The share of the cards the student should still know on the day, 0 to 1. `None` with too few cards.
    pub ready: Option<f64>,
    /// Still to answer today, weakest first.
    pub today: Vec<CardRef>,
    /// Answered today already.
    pub done: usize,
    /// Cards there is no room for before the exam, at `DAY_CAP` a day.
    pub wont_fit: usize,
}

/// Noon of a local day in Unix seconds. An exam has a day but often no hour.
fn noon(day: Date, utc_offset: i32) -> i64 {
    (day.days() * 1440 + 720 - i64::from(utc_offset)) * 60
}

/// The share of `cards` the student should still know at noon on `date` (C3).
pub fn ready<'a>(cards: impl IntoIterator<Item = &'a Card>, date: Date, utc_offset: i32) -> Option<f64> {
    let at = noon(date, utc_offset);
    let known: Vec<f64> = cards.into_iter().map(|c| recall(&c.memory, at)).collect();
    (known.len() >= ENOUGH).then(|| known.iter().sum::<f64>() / known.len() as f64)
}

/// The answers a card still needs, from `from` on, to hold until the exam: right each time, on the day it
/// fades. Dividing the cards by the days instead leaves the reviews for the end: 60 cards in two weeks went
/// from 5 a day to 22 on the last. Counting them keeps it near 11 all the way, for the same share known.
fn answers_left(m: &Memory, from: Date, exam: Date, utc_offset: i32) -> usize {
    let (at, last) = (noon(exam, utc_offset), exam.add_days(-1));
    let fades = |m: &Memory| m.last_review.map_or(from, |t| local_parts(t, utc_offset).0.add_days((m.stability.round() as i64).max(1)));
    let (mut m, mut day, mut n) = (*m, from, 0);
    while n < 6 && day <= last && recall(&m, at) < HOLDS {
        day = fades(&m).min(last).max(day);
        m = review(&m, Rating::Good, noon(day, utc_offset));
        n += 1;
        day = day.add_days(1);
    }
    n
}

/// What each run asks for today, the nearest exam first (C4, C5, C7). It is worked out from the cards every
/// time, so a missed day spreads over the ones left by itself.
pub fn plan(runs: &[ExamRun], decks: &[Deck], today: Date, utc_offset: i32) -> Vec<RunToday> {
    let mut runs: Vec<&ExamRun> = runs.iter().filter(|r| r.after.is_none() && r.date >= today).collect();
    runs.sort_by(|a, b| (a.date, &a.deadline).cmp(&(b.date, &b.deadline)));
    let by_id: BTreeMap<&str, &Deck> = decks.iter().map(|d| (d.id.as_str(), d)).collect();
    let answered = |c: &Card| c.memory.last_review.is_some_and(|at| local_parts(at, utc_offset).0 >= today);
    let cards = |r: &ExamRun| -> Vec<(CardRef, &Card)> {
        let ids: BTreeSet<&str> = r.decks.iter().map(String::as_str).collect();
        ids.into_iter()
            .filter_map(|id| by_id.get(id))
            .flat_map(|d| d.cards.iter().map(|c| (CardRef { deck: d.id.clone(), card: c.id.clone() }, c)))
            .collect()
    };
    let done: HashSet<CardRef> = runs.iter().flat_map(|r| cards(r)).filter(|(_, c)| answered(c)).map(|(at, _)| at).collect();
    let mut room = DAY_CAP.saturating_sub(done.len());
    let room_today = room;
    // Cards a nearer exam already needs, and the ones it takes today.
    let mut needed: HashSet<CardRef> = HashSet::new();
    let mut taken: HashSet<CardRef> = HashSet::new();
    runs.iter()
        .map(|r| {
            let all = cards(r);
            let (at, days) = (noon(r.date, utc_offset), r.date.days_since(today));
            let left = days.max(1) as usize;
            let (mut work, mut done) = (0, 0);
            let mut fading: Vec<(f64, CardRef)> = vec![];
            for (id, c) in &all {
                if answered(c) {
                    done += 1;
                    // A missed card is due again in minutes. It is made up from tomorrow, so a miss doesn't make today longer.
                    let missed = usize::from(c.memory.last_review.is_some_and(|at| c.memory.due - at < 3600));
                    work += (1 + answers_left(&c.memory, today.add_days(1), r.date, utc_offset)).saturating_sub(missed).max(1);
                } else if recall(&c.memory, at) < HOLDS {
                    work += answers_left(&c.memory, today, r.date, utc_offset).max(1);
                    fading.push((recall(&c.memory, at), id.clone()));
                }
            }
            fading.sort_by(|a, b| a.0.total_cmp(&b.0));
            // At one answer a card, what the days left can hold after the nearer exams.
            let new: Vec<CardRef> = fading.iter().map(|(_, id)| id.clone()).filter(|id| !needed.contains(id)).collect();
            let wont_fit = new.len().saturating_sub((room_today + DAY_CAP * (left - 1)).saturating_sub(needed.len()));
            needed.extend(new);
            let share = work.div_ceil(left).saturating_sub(done).min(room);
            let list: Vec<CardRef> = fading.into_iter().map(|(_, id)| id).filter(|id| !taken.contains(id)).take(share).collect();
            room -= list.len();
            taken.extend(list.iter().cloned());
            RunToday { deadline: r.deadline.clone(), date: r.date, days, ready: ready(all.iter().map(|(_, c)| *c), r.date, utc_offset), today: list, done, wont_fit }
        })
        .collect()
}

/// The run's cards missed most, the latest miss first among equals (C6).
pub fn weak(run: &ExamRun, decks: &[Deck], events: &[StudyEvent]) -> Vec<CardRef> {
    let mut misses: BTreeMap<CardRef, (u32, i64)> = BTreeMap::new();
    for e in events.iter().filter(|e| e.rating == Rating::Again && run.decks.contains(&e.deck)) {
        let m = misses.entry(CardRef { deck: e.deck.clone(), card: e.card.clone() }).or_default();
        *m = (m.0 + 1, m.1.max(e.at));
    }
    let there = |c: &CardRef| decks.iter().any(|d| d.id == c.deck && d.cards.iter().any(|x| x.id == c.card));
    let mut out: Vec<_> = misses.into_iter().filter(|(c, _)| there(c)).collect();
    out.sort_by_key(|(_, m)| std::cmp::Reverse(*m));
    out.into_iter().map(|(c, _)| c).take(WEAK).collect()
}

/// The exams and quizzes on the Due list that could have a run and don't (C1, C2).
pub fn offers(list: &[Deadline], runs: &[ExamRun], decks: &[Deck], today: Date, utc_offset: i32) -> Vec<Offer> {
    list.iter()
        .filter(|d| matches!(d.kind, Kind::Quiz | Kind::Exam) && !d.overdue)
        .filter(|d| (0..=OFFER_DAYS).contains(&day_of(d.due, utc_offset).days_since(today)))
        .filter(|d| !runs.iter().any(|r| r.deadline == d.id))
        .filter_map(|d| {
            let subject = d.subject.as_ref()?;
            let decks = decks.iter().filter(|x| x.subject.as_ref() == Some(subject) && !x.cards.is_empty()).map(|x| x.id.clone()).collect();
            Some(Offer { deadline: d.id.clone(), decks })
        })
        .collect()
}

fn day_of(due: Due, utc_offset: i32) -> Date {
    match due {
        Due::Day(d) => d,
        Due::At(at) => local_parts(at, utc_offset).0,
    }
}

/// The runs with the date their exam has now. One whose deadline the student deleted, or left without a date,
/// is out. An eMabini one that isn't listed keeps its date: eMabini drops what has passed, and a sync can
/// come back short. Nothing is deleted here.
pub fn current(runs: &[ExamRun], snap: &Snapshot, mabini: &MabiniData, utc_offset: i32) -> Vec<ExamRun> {
    let date = |r: &ExamRun| match r.deadline.split_once(':')? {
        ("own", id) => snap.own_deadlines.iter().find(|o| o.id == id).map(|o| o.date),
        ("syl", rest) => {
            // A subject code can hold a colon; an item's id is digits.
            let (code, item) = rest.rsplit_once(':')?;
            snap.syllabus.get(code)?.items.iter().find(|i| i.id == item)?.date
        }
        ("mab", _) => Some(mabini.deadlines.iter().find(|d| r.deadline == format!("mab:{}", d.id)).map_or(r.date, |d| local_parts(d.due, utc_offset).0)),
        _ => None,
    };
    runs.iter().filter_map(|r| Some(ExamRun { date: date(r)?, ..r.clone() })).collect()
}

/// The runs to ask "How did it go?" about (C9): from the evening of the exam, or as soon as it is ticked
/// done. After a week it isn't asked anymore. `done` is the Due list's ticks.
pub fn to_ask<'a>(runs: &'a [ExamRun], done: &BTreeSet<String>, now: Moment) -> Vec<&'a ExamRun> {
    let over = |r: &ExamRun| done.contains(&r.deadline) || (r.date, ASK_AT) <= (now.date, now.minute);
    runs.iter().filter(|r| r.after.is_none() && over(r) && now.date.days_since(r.date) <= ASK_DAYS).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::deadline::{OwnDeadline, Source};
    use crate::study_log::answered;

    const PH: i32 = 480;

    fn dec(d: i64) -> Date {
        Date::new(2026, 12, 1).add_days(d - 1)
    }
    fn deck(id: &str, n: usize) -> Deck {
        let card = |i: usize| Card { id: i.to_string(), front: i.to_string(), back: i.to_string(), accepted: vec![], wrong: vec![], memory: Memory::new(0) };
        Deck { id: id.into(), name: id.into(), subject: Some("COMP 001".into()), cards: (1..=n).map(card).collect() }
    }
    fn run(id: &str, day: i64, decks: &[&str]) -> ExamRun {
        ExamRun { deadline: id.into(), date: dec(day), decks: decks.iter().map(|d| d.to_string()).collect(), after: None }
    }
    /// Answers what the plan asks for, all right, and returns how many that was.
    fn study(decks: &mut [Deck], runs: &[ExamRun], day: i64) -> usize {
        let list: Vec<CardRef> = plan(runs, decks, dec(day), PH).into_iter().flat_map(|r| r.today).collect();
        for c in &list {
            answer(decks, c, day, Rating::Good);
        }
        list.len()
    }
    fn answer(decks: &mut [Deck], c: &CardRef, day: i64, rating: Rating) {
        let card = decks.iter_mut().find(|d| d.id == c.deck).unwrap().cards.iter_mut().find(|x| x.id == c.card).unwrap();
        card.memory = review(&card.memory, rating, noon(dec(day), PH));
    }

    #[test]
    fn c3_ready_is_the_share_still_known_that_day() {
        let mut d = deck("a", 10);
        assert_eq!(ready(&d.cards, dec(8), PH), Some(0.0), "nothing studied");
        for c in &mut d.cards[..5] {
            // FSRS gives a card 90% at the end of its stability.
            c.memory = Memory { stability: 7.0, reps: 1, last_review: Some(noon(dec(1), PH)), ..c.memory };
        }
        assert!((ready(&d.cards, dec(8), PH).unwrap() - 0.45).abs() < 1e-9, "half the cards at 90%");
        assert_eq!(ready(&d.cards[..9], dec(8), PH), None, "nine cards say nothing");
    }

    #[test]
    fn c4_the_cards_spread_evenly_and_hold_on_the_day() {
        for (cards, days, a_day) in [(20, 7, 8), (60, 14, 14), (60, 21, 10), (150, 21, 25)] {
            let (mut decks, runs) = (vec![deck("a", cards)], [run("own:1", 1 + days, &["a"])]);
            let load: Vec<usize> = (1..=days).map(|d| study(&mut decks, &runs, d)).collect();
            assert!(load.iter().all(|n| *n <= a_day), "{cards} cards in {days} days: {load:?}");
            assert!(*load.last().unwrap() <= load[0], "no pile on the last day: {load:?}");
            assert!(ready(&decks[0].cards, dec(1 + days), PH).unwrap() > 0.92, "{:?}", ready(&decks[0].cards, dec(1 + days), PH));
        }
    }

    #[test]
    fn c4_todays_share_counts_down_as_it_is_answered() {
        let (mut decks, runs) = (vec![deck("a", 40)], [run("own:1", 11, &["a"])]);
        let start = plan(&runs, &decks, dec(1), PH)[0].today.clone();
        assert!((5..=12).contains(&start.len()), "{}", start.len());
        for (i, c) in start.iter().enumerate() {
            let now = &plan(&runs, &decks, dec(1), PH)[0];
            assert_eq!((now.done, now.today.len()), (i, start.len() - i));
            answer(&mut decks, c, 1, Rating::Good);
        }
        assert!(plan(&runs, &decks, dec(1), PH)[0].today.is_empty(), "and then today is done");
    }

    /// Every day of 400 random decks and exams, with misses and days off.
    #[test]
    fn c4_finishing_today_doesnt_bring_more_of_it() {
        let mut seed = 7u64;
        let mut rnd = |n: u64| {
            seed = seed.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
            (seed >> 33) % n
        };
        let (mut days, mut grew) = (0, 0);
        for _ in 0..400 {
            let exam = 2 + rnd(20) as i64;
            let (mut decks, runs) = (vec![deck("a", 5 + rnd(80) as usize)], [run("own:1", exam, &["a"])]);
            for day in 1..exam {
                if rnd(5) == 0 {
                    continue; // a day off
                }
                let list = plan(&runs, &decks, dec(day), PH)[0].today.clone();
                for c in &list {
                    answer(&mut decks, c, day, if rnd(10) > 1 { Rating::Good } else { Rating::Again });
                }
                let more = plan(&runs, &decks, dec(day), PH)[0].today.len();
                assert!(more <= 1, "{more} more after {}", list.len());
                days += 1;
                grew += more;
            }
        }
        assert!(grew * 10 < days, "{grew} of {days} days");
    }

    #[test]
    fn c4_an_early_answer_raises_the_ready_number() {
        let (mut decks, runs) = (vec![deck("a", 12)], [run("own:1", 11, &["a"])]);
        for i in 1..=12 {
            answer(&mut decks, &CardRef { deck: "a".into(), card: i.to_string() }, 1, Rating::Easy);
        }
        let ready = |decks: &[Deck], day| plan(&runs, decks, dec(day), PH)[0].ready.unwrap();
        let before = ready(&decks, 5);
        assert!(decks[0].cards[0].memory.due > noon(dec(5), PH), "none of them is due yet");
        answer(&mut decks, &CardRef { deck: "a".into(), card: "1".into() }, 5, Rating::Good);
        assert!(ready(&decks, 5) > before);
    }

    #[test]
    fn c4_the_weakest_come_first_on_the_last_day() {
        let (mut decks, runs) = (vec![deck("a", 12)], [run("own:1", 11, &["a"])]);
        for i in 1..=11 {
            answer(&mut decks, &CardRef { deck: "a".into(), card: i.to_string() }, 9, if i == 3 { Rating::Again } else { Rating::Good });
        }
        let last = &plan(&runs, &decks, dec(10), PH)[0];
        assert_eq!(last.today.iter().map(|c| c.card.as_str()).take(2).collect::<Vec<_>>(), ["12", "3"], "the new one, then the missed one");
    }

    #[test]
    fn c5_a_missed_day_spreads_over_the_ones_left() {
        let (mut decks, runs) = (vec![deck("a", 60)], [run("own:1", 15, &["a"])]);
        let mut load = vec![];
        for day in (1..=14).filter(|d| !(4..=6).contains(d)) {
            load.push(study(&mut decks, &runs, day));
        }
        assert!(load[3] <= load[2] + 4, "three missed days don't land on the fourth: {load:?}");
        assert!(load.iter().all(|n| *n <= 20), "{load:?}");
    }

    #[test]
    fn c7_the_nearest_exam_goes_first_and_a_day_has_sixty() {
        let decks = [deck("a", 300), deck("b", 30)];
        let runs = [run("own:late", 11, &["a"]), run("own:soon", 3, &["b"])];
        let p = plan(&runs, &decks, dec(1), PH);
        assert_eq!(p.iter().map(|r| r.deadline.as_str()).collect::<Vec<_>>(), ["own:soon", "own:late"]);
        assert!(p[0].today.len() >= 15);
        assert_eq!(p[0].today.len() + p[1].today.len(), 60);
        assert_eq!((p[0].wont_fit, p[1].wont_fit), (0, 0), "330 fit in ten days of sixty");
    }

    #[test]
    fn c7_it_says_what_wont_fit() {
        let runs = [run("own:1", 3, &["a"])];
        let mut decks = [deck("a", 150)];
        let p = plan(&runs, &decks, dec(1), PH);
        assert_eq!((p[0].today.len(), p[0].wont_fit), (60, 30), "two days of sixty");
        study(&mut decks, &runs, 1);
        let p = plan(&runs, &decks, dec(1), PH);
        assert_eq!((p[0].done, p[0].today.len(), p[0].wont_fit), (60, 0, 30), "the same after today's sixty");
    }

    #[test]
    fn c7_a_card_in_two_exams_is_asked_once() {
        let decks = [deck("a", 20)];
        let runs = [run("own:1", 2, &["a", "a", "gone"]), run("own:2", 3, &["a"])];
        let p = plan(&runs, &decks, dec(1), PH);
        assert_eq!((p[0].today.len(), p[1].today.len(), p[1].wont_fit), (20, 0, 0));
    }

    #[test]
    fn c4_on_the_exam_day_the_weak_ones_are_there_and_after_it_nothing() {
        let (decks, runs) = ([deck("a", 12)], [run("own:1", 5, &["a"])]);
        let p = plan(&runs, &decks, dec(5), PH);
        assert_eq!((p[0].days, p[0].today.len()), (0, 12));
        assert!(plan(&runs, &decks, dec(6), PH).is_empty());
        assert_eq!(plan(&[run("own:1", 5, &[])], &decks, dec(1), PH)[0].today, []);
    }

    #[test]
    fn c6_weak_spots_are_the_five_missed_most() {
        let decks = [deck("d", 9)];
        let miss = |card: &str, at| StudyEvent { rating: Rating::Again, at, ..answered(card, dec(1)) };
        let mut events: Vec<StudyEvent> = (1..=9).flat_map(|c| (0..c).map(move |i| (c, i))).map(|(c, i)| miss(&c.to_string(), i)).collect();
        events.extend((0..20).map(|i| answered("1", dec(1)).tap(i)));
        events.extend((0..30).map(|i| miss("gone", i)));
        let run = run("own:1", 5, &["d"]);
        assert_eq!(weak(&run, &decks, &events).iter().map(|c| c.card.as_str()).collect::<Vec<_>>(), ["9", "8", "7", "6", "5"]);
        let even = [miss("1", 5), miss("2", 9)];
        assert_eq!(weak(&run, &decks, &even)[0].card, "2", "the latest miss first");
    }

    trait Tap {
        fn tap(self, at: i64) -> Self;
    }
    impl Tap for StudyEvent {
        fn tap(self, at: i64) -> StudyEvent {
            StudyEvent { at, ..self }
        }
    }

    #[test]
    fn c1_c2_an_exam_within_21_days_is_offered_with_its_subjects_decks() {
        let due = |id: &str, kind, day, subject: Option<&str>| Deadline { id: id.into(), source: Source::Own, subject: subject.map(Into::into), course: None, title: "x".into(), kind, due: Due::Day(dec(day)), overdue: false, url: None };
        let comp = Some("COMP 001");
        let list = [
            due("exam", Kind::Exam, 22, comp),
            due("far", Kind::Exam, 23, comp),
            due("quiz", Kind::Quiz, 1, comp),
            due("project", Kind::Project, 5, comp),
            due("nodeck", Kind::Exam, 5, Some("MATH 101")),
            due("nosubject", Kind::Exam, 5, None),
            due("planned", Kind::Exam, 5, comp),
        ];
        let got = offers(&list, &[run("planned", 5, &["a"])], &[deck("a", 3), deck("empty", 0)], dec(1), PH);
        let got: Vec<(&str, usize)> = got.iter().map(|o| (o.deadline.as_str(), o.decks.len())).collect();
        assert_eq!(got, [("exam", 1), ("quiz", 1), ("nodeck", 0)]);
    }

    #[test]
    fn errors_a_moved_exam_moves_its_run_and_a_deleted_one_closes_it() {
        let own = |id: &str, day| OwnDeadline { id: id.into(), title: "x".into(), subject: None, kind: Kind::Exam, date: dec(day) };
        let mut snap = Snapshot { own_deadlines: vec![own("1", 9)], ..Default::default() };
        let plan: crate::syllabus::Plan = serde_json::from_value(serde_json::json!({ "items": [
            { "id": "4", "topic": "Midterm", "kind": "exam", "week": null, "date": dec(12), "done": false },
            { "id": "5", "topic": "Final", "kind": "exam", "week": null, "date": null, "done": false },
        ] })).unwrap();
        snap.syllabus.insert("A:B".into(), plan);
        let runs = [run("own:1", 5, &[]), run("own:2", 5, &[]), run("syl:A:B:4", 5, &[]), run("syl:A:B:5", 5, &[]), run("mab:7", 5, &[]), run("junk", 5, &[])];
        let now: Vec<(String, Date)> = current(&runs, &snap, &MabiniData::default(), PH).into_iter().map(|r| (r.deadline, r.date)).collect();
        assert_eq!(now, [("own:1".into(), dec(9)), ("syl:A:B:4".into(), dec(12)), ("mab:7".into(), dec(5))]);
    }

    #[test]
    fn c9_it_asks_from_the_evening_of_the_exam_for_a_week() {
        let runs = [run("own:1", 5, &["a"])];
        let at = |d, minute| Moment { date: dec(d), minute };
        let none = BTreeSet::new();
        let asks = |now| !to_ask(&runs, &none, now).is_empty();
        assert_eq!([at(5, 17 * 60 + 59), at(5, 18 * 60), at(12, 600), at(13, 0)].map(asks), [false, true, true, false]);
        assert_eq!(to_ask(&runs, &BTreeSet::from(["own:1".into()]), at(4, 600)).len(), 1, "ticked done early");
        let answered = [ExamRun { after: Some(After { went: Went::Okay, score: None }), ..runs[0].clone() }];
        assert!(to_ask(&answered, &none, at(6, 0)).is_empty() && plan(&answered, &[deck("a", 12)], dec(1), PH).is_empty(), "and then it is over");
    }
}
