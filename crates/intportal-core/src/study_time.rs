//! When to study (spec 076): a time for each day of the week, suggested from the free hours in the timetable
//! and kept out of the classes. Pure.

use crate::model::ClassSession;
use crate::today::{meetings_from, Date, Layers, Marks};
use serde::{Deserialize, Serialize};

/// The shortest gap worth a suggestion, and the walk between a class and studying (C2), in minutes.
const SHORTEST: u16 = 40;
const WALK: u16 = 10;
/// With no gap (C3): this, or an hour after a class that ends late, and never past the last one.
const EVENING: u16 = 19 * 60 + 30;
const LATE_CLASS: u16 = 18 * 60 + 30;
const LATEST: u16 = 21 * 60 + 30;
/// The end of the quiet hours (042 C15). An earlier time is sent then, so it is what has to be free.
const EARLIEST: u16 = 7 * 60;

/// Minutes after midnight for each day, Monday first. `None` for no reminder that day.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(from = "Saved")]
pub struct Week(pub [Option<u16>; 7]);

/// Before 076 there was one time for every day.
#[derive(Deserialize)]
#[serde(untagged)]
enum Saved {
    Every(u16),
    Days([Option<u16>; 7]),
}

impl From<Saved> for Week {
    fn from(s: Saved) -> Week {
        match s {
            Saved::Every(minute) => Week([Some(minute); 7]),
            Saved::Days(days) => Week(days),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Suggestion {
    pub minute: u16,
    /// The code of the class it follows, for a gap between two (C4).
    pub after: Option<String>,
}

/// A time for each day, Monday first (C2, C3), from the term's timetable: what the student changed for one week
/// only is left out. `None` when a class ends too late to study after it.
pub fn suggest(sessions: &[ClassSession], marks: &Marks) -> [Option<Suggestion>; 7] {
    let marks = Marks {
        mode: Layers { term: marks.mode.term.clone(), ..Default::default() },
        moved: Layers { term: marks.moved.term.clone(), ..Default::default() },
    };
    // Any Monday: without single weeks they are all the same.
    let monday = Date::new(2026, 1, 5);
    let week = meetings_from(sessions, &marks, monday, 7);
    std::array::from_fn(|i| {
        let mut longest: Option<(u16, u16, &str)> = None;
        let mut last: Option<(u16, &str)> = None;
        for s in week.iter().filter(|m| m.date == monday.add_days(i as i64)).map(|m| &m.session) {
            if let Some((end, code)) = last {
                let gap = s.start.saturating_sub(end);
                if gap >= SHORTEST && longest.is_none_or(|(most, ..)| gap > most) {
                    longest = Some((gap, end, code));
                }
            }
            if last.is_none_or(|(end, _)| s.end > end) {
                last = Some((s.end, &s.subject_code));
            }
        }
        if let Some((_, end, code)) = longest {
            return Some(Suggestion { minute: end + WALK, after: Some(code.into()) });
        }
        let minute = match last {
            Some((end, _)) if end > LATE_CLASS => Some((end + 60).min(LATEST)).filter(|&m| m >= end + WALK),
            _ => Some(EVENING),
        };
        minute.map(|minute| Suggestion { minute, after: None })
    })
}

impl Week {
    /// The time on one date (C7). One that falls in a class waits until ten minutes after it, and if that is
    /// too late the day has none.
    pub fn at(&self, date: Date, sessions: &[ClassSession], marks: &Marks) -> Option<u16> {
        let chosen = self.0[usize::from(date.weekday().number()) - 1]?.max(EARLIEST);
        // By start time, so moving past one class can only land in a later one.
        let minute = meetings_from(sessions, marks, date, 1).iter().fold(chosen, |at, m| if (m.session.start..m.session.end).contains(&at) { m.session.end + WALK } else { at });
        (minute == chosen || minute <= LATEST).then_some(minute)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::Weekday::{self, *};
    use crate::today::{Mark, Slot};

    fn class(code: &str, day: Weekday, start: (u16, u16), end: (u16, u16)) -> ClassSession {
        let min = |(h, m)| h * 60 + m;
        ClassSession { subject_code: code.into(), description: String::new(), faculty: String::new(), day, start: min(start), end: min(end), occurrence: 0, own: false, room: String::new() }
    }
    /// Monday's suggestion, as "10:40 A" or "19:30".
    fn monday(sessions: &[ClassSession]) -> String {
        said(&suggest(sessions, &Marks::default())[0])
    }
    fn said(s: &Option<Suggestion>) -> String {
        s.as_ref().map_or("none".into(), |s| format!("{}:{:02}{}", s.minute / 60, s.minute % 60, s.after.as_ref().map_or(String::new(), |a| format!(" {a}"))))
    }
    /// 2026-12-07 is a Monday.
    const MON: Date = Date { y: 2026, m: 12, d: 7 };

    #[test]
    fn c2_the_longest_gap_ten_minutes_after_the_class() {
        let day = [class("A", Monday, (7, 30), (9, 0)), class("B", Monday, (10, 0), (11, 30)), class("C", Monday, (13, 30), (15, 0))];
        assert_eq!(monday(&day), "11:40 B");
        let tie = [class("A", Monday, (7, 30), (9, 0)), class("B", Monday, (10, 0), (11, 0)), class("C", Monday, (12, 0), (13, 0))];
        assert_eq!(monday(&tie), "9:10 A", "the earlier of two hours");
    }

    #[test]
    fn c2_under_forty_minutes_is_no_gap() {
        let day = |start| [class("A", Monday, (8, 0), (9, 0)), class("B", Monday, start, (11, 0))];
        assert_eq!((monday(&day((9, 39))), monday(&day((9, 40)))), ("19:30".into(), "9:10 A".into()));
    }

    #[test]
    fn c2_a_class_inside_another_makes_no_gap() {
        let day = [class("LONG", Monday, (8, 0), (12, 0)), class("IN", Monday, (8, 30), (9, 0)), class("B", Monday, (13, 0), (14, 0))];
        assert_eq!(monday(&day), "12:10 LONG");
    }

    #[test]
    fn c2_vacant_classes_are_free_and_online_ones_are_not() {
        let day = [class("A", Monday, (8, 0), (9, 0)), class("B", Monday, (9, 0), (11, 0)), class("C", Monday, (11, 0), (12, 0))];
        let with = |mark, week| {
            let mut marks = Marks::default();
            marks.mode.set(&day[1].id(), week, Some(mark));
            said(&suggest(&day, &marks)[0])
        };
        assert_eq!((with(Mark::Online, None), with(Mark::Vacant, None)), ("19:30".into(), "9:10 A".into()));
        assert_eq!(with(Mark::Vacant, Some(MON)), "19:30", "one free week is not the timetable");
    }

    #[test]
    fn c3_the_evening_when_there_is_no_gap() {
        assert_eq!(monday(&[]), "19:30");
        let ends = |h, m| monday(&[class("A", Monday, (17, 0), (h, m))]);
        assert_eq!([ends(18, 30), ends(18, 31), ends(20, 0), ends(21, 0)], ["19:30", "19:31", "21:00", "21:30"]);
        assert_eq!([ends(21, 20), ends(21, 21), ends(22, 0)], ["21:30", "none", "none"], "ten minutes after a class or not at all");
    }

    #[test]
    fn c1_each_day_has_its_own() {
        let week = suggest(&[class("A", Monday, (8, 0), (9, 0)), class("B", Monday, (12, 0), (13, 0)), class("C", Sunday, (18, 0), (20, 0))], &Marks::default());
        assert_eq!(week.each_ref().map(said), ["9:10 A", "19:30", "19:30", "19:30", "19:30", "19:30", "21:00"]);
    }

    #[test]
    fn c7_never_in_a_class() {
        let all = |h: u16, m: u16| Week([Some(h * 60 + m); 7]);
        let day = [class("A", Monday, (9, 0), (10, 0)), class("B", Monday, (10, 5), (11, 0)), class("C", Monday, (20, 0), (21, 30))];
        let at = |w: Week, date| w.at(date, &day, &Marks::default()).map(|m| (m / 60, m % 60));
        assert_eq!(at(all(8, 59), MON), Some((8, 59)));
        assert_eq!(at(all(10, 0), MON), Some((10, 0)), "the minute it ends is free");
        assert_eq!(at(all(9, 0), MON), Some((11, 10)), "ten past ten is in the next one");
        assert_eq!(at(all(20, 30), MON), None, "21:40 is too late");
        assert_eq!(at(all(20, 30), MON.add_days(1)), Some((20, 30)), "no class on Tuesday");
        assert_eq!(at(all(21, 45), MON), Some((21, 45)), "a time the student chose is left alone");
        assert_eq!(at(Week([None; 7]), MON), None);
        let early = [class("A", Monday, (7, 0), (8, 30))];
        assert_eq!(all(6, 15).at(MON, &early, &Marks::default()), Some(8 * 60 + 40), "quiet until 7, and in class then");
    }

    #[test]
    fn c7_follows_a_class_moved_for_one_week() {
        let day = [class("A", Tuesday, (14, 0), (15, 0))];
        let mut marks = Marks::default();
        marks.moved.set(&day[0].id(), Some(MON), Some(Slot { day: Monday, start: 14 * 60, end: 15 * 60 }));
        let week = Week([Some(14 * 60 + 30); 7]);
        assert_eq!([0, 1, 8].map(|d| week.at(MON.add_days(d), &day, &marks)), [Some(15 * 60 + 10), Some(14 * 60 + 30), Some(15 * 60 + 10)]);
    }

    #[test]
    fn one_saved_time_reads_as_seven() {
        assert_eq!(serde_json::from_str::<Week>("1170").unwrap(), Week([Some(1170); 7]));
        let week = Week([Some(550), None, None, Some(1170), None, None, None]);
        assert_eq!(serde_json::from_str::<Week>(&serde_json::to_string(&week).unwrap()).unwrap(), week);
    }
}
