//! Three small quests a day (spec 066 C11, C12): one about cards, one about school, one harder. They are
//! picked by rule from what is true when the day is first opened, so each one can be finished that day, and
//! what was already done that day counts. Pure: the store keeps today's board.

use crate::deadline::{local_date, local_parts, Deadline, Source};
use crate::notes::{class_key, day_key, Note};
use crate::study_log::DayTotal;
use crate::syllabus::Kind;
use crate::today::Date;
use serde::{Deserialize, Serialize};

/// XP for one quest (C8).
pub const QUEST_XP: u32 = 10;
/// The most due cards a quest asks to clear.
const MOST_DUE: usize = 60;
const NEW_CARDS: usize = 5;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Quest {
    /// Answer this many different cards.
    Answer { cards: u32 },
    /// Answer the cards due when it was picked: that many more than the day's total then. Cards fall due all
    /// day and a miss comes back in minutes, so waiting for none to be due could take the student past them.
    Clear { cards: usize, to: u32 },
    /// Have this many cards in all.
    Add { to: usize },
    /// Finish a deadline.
    Tick { id: String, title: String },
    /// Write in tomorrow's note.
    PlanTomorrow { note: String },
    ClassNote { subject: String },
    AnyNote,
    /// Meet the daily goal.
    Goal { cards: u32 },
    Right { answers: u32 },
    Minutes { minutes: u32 },
    /// Make today a study day.
    StudyDay,
}

/// What is true now. `today` is the day studying counts for (`study_log::day_for`), and `total` is that day's.
#[derive(Debug, Clone)]
pub struct Facts<'a> {
    pub today: Date,
    pub utc_offset: i32,
    pub total: DayTotal,
    pub goal: u32,
    /// Cards in every deck, and how many are due.
    pub cards: usize,
    pub due: usize,
    /// Deadlines not done yet (`deadline::deadlines`).
    pub open: &'a [Deadline],
    /// Subject codes that meet today.
    pub classes: &'a [String],
    pub notes: &'a [Note],
}

impl Facts<'_> {
    fn wrote(&self, key: &str) -> bool {
        self.notes.iter().any(|n| n.key == key && self.touched(n))
    }

    fn touched(&self, n: &Note) -> bool {
        !n.text.trim().is_empty() && local_parts(n.updated, self.utc_offset).0 == self.today
    }
}

impl Quest {
    pub fn done(&self, f: &Facts) -> bool {
        match self {
            Quest::Answer { cards } | Quest::Goal { cards } => f.total.cards >= *cards,
            Quest::Clear { to, .. } => f.total.cards >= *to || (f.due == 0 && f.total.cards > 0),
            Quest::Add { to } => f.cards >= *to,
            // Gone counts as done: eMabini can drop one, and a quest must never be left impossible.
            Quest::Tick { id, .. } => !f.open.iter().any(|d| d.id == *id),
            Quest::PlanTomorrow { note } => f.notes.iter().any(|n| n.key == *note && !n.text.trim().is_empty()),
            Quest::ClassNote { subject } => f.wrote(&class_key(subject)),
            Quest::AnyNote => f.notes.iter().any(|n| f.touched(n)),
            Quest::Right { answers } => f.total.right >= *answers,
            Quest::Minutes { minutes } => f.total.ms >= u64::from(*minutes) * 60_000,
            Quest::StudyDay => f.total.studied,
        }
    }

    pub fn line(&self) -> String {
        let cards = |n: usize| if n == 1 { "1 card".to_string() } else { format!("{n} cards") };
        match self {
            Quest::Answer { cards: n } => format!("Answer {}", cards(*n as usize)),
            Quest::Clear { cards: n, .. } => format!("Answer the {} due", cards(*n)),
            Quest::Add { .. } => format!("Add {}", cards(NEW_CARDS)),
            Quest::Tick { title, .. } => format!("Finish {title}"),
            Quest::PlanTomorrow { .. } => "Write a note for tomorrow".into(),
            Quest::ClassNote { subject } => format!("Add to your {subject} note"),
            Quest::AnyNote => "Write something in your notes".into(),
            Quest::Goal { cards: n } => format!("Meet your goal of {}", cards(*n as usize)),
            Quest::Right { answers } => format!("Get {answers} right"),
            Quest::Minutes { minutes } => format!("Study for {minutes} minutes"),
            Quest::StudyDay => "Make today a study day".into(),
        }
    }
}

/// Today's three, and which are done.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Board {
    pub day: Date,
    pub quests: [Quest; 3],
    pub done: [bool; 3],
}

impl Board {
    pub fn pick(f: &Facts) -> Board {
        // The day turns the list, so tomorrow asks for something else. Nothing here is random.
        let turn = |of: Vec<Quest>| of.get(f.today.days().rem_euclid(of.len().max(1) as i64) as usize).cloned();
        let few = f.goal.div_ceil(2).min(f.cards as u32);
        let clear = Quest::Clear { cards: f.due, to: f.total.cards + f.due as u32 };
        let mut cards = vec![];
        if f.cards > 0 {
            cards.push(Quest::Answer { cards: few });
        }
        if (1..=f.goal as usize).contains(&f.due) {
            cards.push(clear.clone());
        }

        let mut school: Vec<Quest> = f
            .open
            .iter()
            .find(|d| {
                // An exam or quiz in class can't be finished before its day. One on eMabini can.
                let sat = matches!(d.kind, Kind::Quiz | Kind::Exam) && d.source != Source::Mabini;
                local_date(d.due, f.utc_offset) <= f.today.add_days(i64::from(!sat))
            })
            .map(|d| Quest::Tick { id: d.id.clone(), title: d.title.clone() })
            .into_iter()
            .collect();
        school.push(Quest::PlanTomorrow { note: day_key(f.today.add_days(1)) });
        school.extend(turn_class(f).map(|subject| Quest::ClassNote { subject }));
        school.retain(|q| !q.done(f));

        let mut hard = vec![];
        // Fewer cards than the goal would mean the same few over and over.
        if f.cards >= f.goal as usize {
            hard.push(Quest::Right { answers: f.goal + f.goal / 2 });
            hard.push(Quest::Minutes { minutes: if f.goal > 10 { 10 } else { 5 } });
            hard.push(Quest::Goal { cards: f.goal });
        }
        if (f.goal as usize + 1..=MOST_DUE).contains(&f.due) {
            hard.push(clear);
        }
        let quests = [
            turn(cards).unwrap_or(Quest::Add { to: f.cards + NEW_CARDS }),
            turn(school).unwrap_or(Quest::AnyNote),
            turn(hard).unwrap_or(Quest::StudyDay),
        ];
        Board { day: f.today, quests, done: [false; 3] }
    }

    /// Marks what is done by now and returns how many are, in all. One that was done stays done.
    pub fn check(&mut self, f: &Facts) -> u32 {
        for (q, done) in self.quests.iter().zip(&mut self.done) {
            *done = *done || q.done(f);
        }
        self.done.iter().map(|d| u32::from(*d)).sum()
    }
}

/// One of today's classes, a different one each week.
fn turn_class(f: &Facts) -> Option<String> {
    let week = f.today.days().div_euclid(7) as usize;
    f.classes.get(week % f.classes.len().max(1)).cloned()
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use crate::deadline::{Due, Source};
    use crate::syllabus::Kind;

    fn dec(d: i64) -> Date {
        Date::new(2026, 12, 1).add_days(d - 1)
    }
    pub(crate) fn facts(today: Date) -> Facts<'static> {
        Facts { today, utc_offset: 480, total: DayTotal::default(), goal: 10, cards: 0, due: 0, open: &[], classes: &[], notes: &[] }
    }
    fn noon(day: Date) -> i64 {
        day.days() * 86_400 + 4 * 3600
    }
    fn note(key: &str, text: &str, day: Date) -> Note {
        Note { key: key.into(), text: text.into(), title: None, updated: noon(day), subject: None, pinned: false, photos: 0 }
    }
    fn due(id: &str, day: Date) -> Deadline {
        Deadline { id: id.into(), source: Source::Own, subject: None, course: None, title: "Lab 4".into(), kind: Kind::Project, due: Due::Day(day), overdue: false, url: None }
    }
    fn picks(f: &Facts) -> Vec<Quest> {
        // Every quest a fortnight can bring, with the facts the same each day.
        let mut out: Vec<Quest> = vec![];
        for n in 0..14 {
            for q in Board::pick(&Facts { today: f.today.add_days(n), ..f.clone() }).quests {
                if !out.iter().any(|x| std::mem::discriminant(x) == std::mem::discriminant(&q)) {
                    out.push(q);
                }
            }
        }
        out
    }

    #[test]
    fn c11_a_new_student_with_nothing_gets_three_that_can_be_done() {
        let b = Board::pick(&facts(dec(1)));
        assert_eq!(b.quests, [Quest::Add { to: 5 }, Quest::PlanTomorrow { note: "day:2026-12-02".into() }, Quest::StudyDay]);
        assert_eq!(b.quests.map(|q| q.line()), ["Add 5 cards", "Write a note for tomorrow", "Make today a study day"]);
    }

    /// Whatever is true in the morning, a student who studies and writes that day finishes all three.
    #[test]
    fn c11_every_board_can_be_finished_the_same_day() {
        let mut boards = 0;
        for day in (1..=14).map(dec) {
            for goal in crate::study_log::Habit::GOALS {
                for cards in [0usize, 1, 4, 5, 9, 10, 30, 400] {
                    for due_now in [0, 1, goal as usize, goal as usize + 1, 60, 61, 400].into_iter().filter(|d| *d <= cards) {
                        for (open, classes) in [(vec![], vec![]), (vec![due("own:1", day)], vec!["COMP 001".to_string(), "MATH 101".into()])] {
                            let morning = Facts { goal, cards, due: due_now, open: &open, classes: &classes, ..facts(day) };
                            let mut b = Board::pick(&morning);
                            assert_eq!(b.check(&morning), 0, "nothing is done yet: {b:?}");
                            // Five new cards, then every card once and more until it's twice the goal, 10 s each.
                            let all = cards + if cards == 0 { NEW_CARDS } else { 0 };
                            let answers = (all as u32).max(goal * 2).max(60);
                            let total = DayTotal { answers, cards: all as u32, right: answers, ms: u64::from(answers) * 10_000, studied: true, ..Default::default() };
                            let notes = [note(&day_key(day.add_days(1)), "bring lab gown", day), note("class:COMP 001", "x", day), note("class:MATH 101", "x", day)];
                            let evening = Facts { total, cards: all, due: 0, open: &[], notes: &notes, ..morning };
                            assert_eq!(b.check(&evening), 3, "{b:?}");
                            boards += 1;
                        }
                    }
                }
            }
        }
        assert!(boards > 1000, "{boards}");
    }

    #[test]
    fn c11_the_days_take_turns() {
        let (open, classes) = ([due("own:1", dec(1))], ["COMP 001".to_string()]);
        let f = Facts { cards: 100, due: 8, open: &open, classes: &classes, ..facts(dec(1)) };
        let kinds = picks(&f);
        assert_eq!(kinds.len(), 8, "{kinds:?}");
        assert_eq!(Board::pick(&f), Board::pick(&f), "the same facts give the same three");
        let busy = Facts { due: 40, ..f };
        assert!(picks(&busy).contains(&Quest::Clear { cards: 40, to: 40 }) && !picks(&Facts { due: 61, ..busy }).iter().any(|q| matches!(q, Quest::Clear { .. })));
    }

    #[test]
    fn c11_school_quests_come_from_real_deadlines_and_classes() {
        let open = [due("own:late", dec(1)), due("own:soon", dec(4))];
        let f = Facts { open: &open, ..facts(dec(3)) };
        let ticks: Vec<Quest> = picks(&f).into_iter().filter(|q| matches!(q, Quest::Tick { .. })).collect();
        assert_eq!(ticks, [Quest::Tick { id: "own:late".into(), title: "Lab 4".into() }]);
        assert!(!picks(&Facts { open: &open[1..], ..facts(dec(1)) }).iter().take(3).any(|q| matches!(q, Quest::Tick { .. })), "three days away isn't for today");
        let notes = [note("day:2026-12-02", "gown", dec(1))];
        assert_eq!(Board::pick(&Facts { notes: &notes, ..facts(dec(1)) }).quests[1], Quest::AnyNote, "tomorrow has its note already");
    }

    #[test]
    fn done_needs_the_real_thing() {
        let f = facts(dec(1));
        let q = Quest::ClassNote { subject: "COMP 001".into() };
        let with = |n: Note| q.done(&Facts { notes: &[n], ..f.clone() });
        assert_eq!([with(note("class:COMP 001", "x", dec(1))), with(note("class:COMP 001", " ", dec(1))), with(note("class:COMP 001", "x", dec(0))), with(note("class:MATH", "x", dec(1)))], [true, false, false, false]);
        let clear = Quest::Clear { cards: 3, to: 5 };
        let after = |cards, due| clear.done(&Facts { total: DayTotal { cards, ..Default::default() }, due, ..f.clone() });
        assert!(!clear.done(&f), "deleting the deck isn't answering it");
        assert_eq!([after(4, 1), after(5, 20), after(4, 0)], [false, true, true], "cards due since don't count against it");
    }

    #[test]
    fn c11_a_tiny_deck_isnt_asked_for_the_impossible() {
        let kinds = picks(&Facts { goal: 30, cards: 1, due: 1, ..facts(dec(1)) });
        assert!(kinds.contains(&Quest::StudyDay) && !kinds.iter().any(|q| matches!(q, Quest::Right { .. } | Quest::Minutes { .. } | Quest::Goal { .. })), "{kinds:?}");
    }

    #[test]
    fn c11_an_exam_in_class_is_only_for_its_own_day() {
        // With tomorrow's note written, a deadline is the only school quest that can come.
        let school = |source, kind, day: i64| {
            let (open, notes) = ([Deadline { source, kind, ..due("x", dec(4)) }], [note(&day_key(dec(day + 1)), "gown", dec(1))]);
            matches!(Board::pick(&Facts { open: &open, notes: &notes, ..facts(dec(day)) }).quests[1], Quest::Tick { .. })
        };
        let eve_and_day = |source, kind| [school(source, kind, 3), school(source, kind, 4)];
        assert_eq!([eve_and_day(Source::Own, Kind::Exam), eve_and_day(Source::Syllabus, Kind::Quiz)], [[false, true]; 2]);
        assert_eq!([eve_and_day(Source::Mabini, Kind::Quiz), eve_and_day(Source::Own, Kind::Project)], [[true, true]; 2]);
    }
}
