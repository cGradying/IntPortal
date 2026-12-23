//! What the website's home page shows is what the app does (spec 077 C4, C5). When one of these fails, change
//! `site/src/routes/+page.svelte` or `site/src/lib/content/memory.ts` with it.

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
