//! What the website's home page shows is what the app does (spec 077 C4, C5). When one of these fails, change
//! `site/src/lib/Story.svelte` or `site/src/lib/content/memory.ts` with it.

use intportal_core::deadline::parse_own;
use intportal_core::study::{recall, review, Memory, Rating};
use intportal_core::today::Date;

#[test]
fn the_pasted_message_makes_the_two_deadlines_on_the_page() {
    let message = "Guys, reminders:\nCOMP 20073 Problem Set 2 due Thursday\nGEED 10053 PETA 1 due Nov 20";
    let subjects = [("COMP 20073".to_string(), "Data Structures and Algorithms".to_string()), ("GEED 10053".into(), "Purposive Communication".into())];
    // The Monday on the page's screens.
    let drafts = parse_own(message, Date::new(2026, 11, 16), &subjects);
    let got: Vec<_> = drafts.iter().map(|d| (d.title.as_str(), d.subject.as_deref(), d.date)).collect();
    assert_eq!(got, [("Problem Set 2", Some("COMP 20073"), Some(Date::new(2026, 11, 19))), ("PETA 1", Some("GEED 10053"), Some(Date::new(2026, 11, 20)))]);
}

#[test]
fn the_chart_is_the_apps_own_schedule() {
    const DAY: i64 = 86_400;
    let once = review(&Memory::new(0), Rating::Good, 0);
    let (mut m, mut shown) = (once, vec![(0, once.stability)]);
    // Answered right on each day the app brings it back.
    while m.due < 30 * DAY {
        let day = m.due / DAY;
        m = review(&m, Rating::Good, m.due);
        shown.push((day, m.stability));
    }
    let rounded: Vec<_> = shown.iter().map(|(day, s)| (*day, (s * 1000.0).round() / 1000.0)).collect();
    assert_eq!(rounded, [(0, 3.173), (3, 10.739), (14, 34.578)]);
    let percent = |m: &Memory| (recall(m, 30 * DAY) * 100.0).round();
    assert_eq!((percent(&m), percent(&once)), (95.0, 56.0));
}

#[test]
fn the_target_slider_is_the_apps_own_answer() {
    use intportal_core::grades::{gpa, needed_average, parse, GradeRow};
    // The sample term: `site/src/lib/content/grades.ts` holds the same one.
    let row = |code: &str, units: &str, grade: &str| GradeRow { subject_code: code.into(), unit: units.into(), final_grade: grade.into(), ..Default::default() };
    let rows = [
        row("COMP 20073", "3", "1.25"),
        row("GEED 10053", "3", "1.50"),
        row("PATHFIT 2", "2", "1.00"),
        row("MATH 20013", "3", ""),
        row("COMP 20083", "3", ""),
        row("GEED 10103", "3", ""),
    ];
    let term = parse(&rows);
    assert_eq!(gpa(&term), Some(1.28));
    let needs: Vec<_> = [1.1, 1.25, 1.5, 2.0].iter().map(|t| needed_average(&term, *t).unwrap()).collect();
    assert_eq!(needs, [0.94, 1.22, 1.69, 2.64]);
}

#[test]
fn the_board_on_the_page_reads_as_its_three_dates() {
    let board = "COMP 20073 Quiz 3 on Friday\nGEED 10053 Reflection due Nov 24\nMATH 20013 Seatwork 4 due tomorrow";
    let subjects = [("COMP 20073".to_string(), "Data Structures and Algorithms".to_string()), ("GEED 10053".into(), "Purposive Communication".into()), ("MATH 20013".into(), "Discrete Structures".into())];
    let drafts = parse_own(board, Date::new(2026, 11, 16), &subjects);
    let got: Vec<_> = drafts.iter().map(|d| (d.title.as_str(), d.subject.as_deref(), d.date)).collect();
    assert_eq!(got, [("Quiz 3", Some("COMP 20073"), Some(Date::new(2026, 11, 20))), ("Reflection", Some("GEED 10053"), Some(Date::new(2026, 11, 24))), ("Seatwork 4", Some("MATH 20013"), Some(Date::new(2026, 11, 17)))]);
}

#[test]
fn the_card_on_the_page_comes_back_when_the_app_says() {
    // Each answer is given on the day the card is due ("k" knew it, "m" missed it), and a miss is
    // asked again ten minutes later. `site/src/lib/content/memory.ts` holds the same table.
    const DAY: i64 = 86_400;
    let gap = |answers: &str| {
        let mut m = Memory::new(0);
        answers.chars().fold(0, |_, a| {
            let now = m.due;
            m = review(&m, if a == 'k' { Rating::Good } else { Rating::Again }, now);
            (m.due - now) / DAY
        })
    };
    let days = [
        ("k", 3), ("kk", 11), ("mk", 1), ("kkk", 35), ("kmk", 1), ("mkk", 2), ("mmk", 1),
        ("kkkk", 101), ("kkmk", 3), ("kmkk", 4), ("mkkk", 6), ("kmmk", 1), ("mkmk", 1), ("mmkk", 2), ("mmmk", 1),
    ];
    let got: Vec<_> = days.iter().map(|(a, _)| (*a, gap(a))).collect();
    assert_eq!(got, days);
}
