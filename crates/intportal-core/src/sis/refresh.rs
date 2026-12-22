//! One sync: read the SIS, then put what it said into the student's store.

use super::Error;
use crate::grades::{self, GradeReport, GradeRow};
use crate::schedule::{self, ScheduleRow};
use crate::store::{Snapshot, Store, StoreError};
use std::collections::BTreeMap;
use std::sync::Mutex;

/// The pages a sync reads; `SisClient` is the real one.
#[allow(async_fn_in_trait)] // only used with concrete types, so `Send` is checked at the call site
pub trait Pages {
    fn host(&self) -> &str;
    async fn schedule(&self) -> Result<Vec<ScheduleRow>, Error>;
    async fn grades(&self) -> Result<(Vec<GradeRow>, BTreeMap<String, String>), Error>;
}

#[derive(Debug, thiserror::Error)]
pub enum RefreshError {
    #[error(transparent)]
    Sis(#[from] Error),
    #[error(transparent)]
    Store(#[from] StoreError),
}

/// Pulls the schedule and current grades into the store, keeping marks,
/// colours and history. `rows` is the schedule a sign-in has already read.
///
/// Every page is read before the store is touched, and the store stays locked from
/// load to save, so an edit the student makes meanwhile is never written over (065 C1).
pub async fn refresh<P: Pages>(store: &Mutex<Store>, portal: &P, rows: Option<Vec<ScheduleRow>>, now: impl Fn() -> String) -> Result<Snapshot, RefreshError> {
    let rows = match rows {
        Some(r) => r,
        None => portal.schedule().await?,
    };
    let synced = schedule::parse(&rows);
    // A grades page that fails keeps the last grades; only an expired
    // session fails the whole sync, so the caller can sign in again.
    let report = match portal.grades().await {
        Ok((rows, summary)) => Some(GradeReport { subjects: grades::parse(&rows), summary, school_year: None, semester: None }),
        Err(Error::SignedOut) => return Err(Error::SignedOut.into()),
        Err(_) => None,
    };

    let store = store.lock().unwrap();
    let mut snap = store.load()?;
    // The SIS sometimes answers with a page that has no table. That never empties
    // what the phone has (065 C2).
    if !synced.is_empty() {
        // The student's own classes stay; only the synced ones are replaced (spec 061 C1).
        let own: Vec<_> = snap.sessions.drain(..).filter(|s| s.own).collect();
        snap.sessions = synced;
        snap.sessions.extend(own);
    }
    if let Some(report) = report.filter(|r| !r.subjects.is_empty() || snap.grades.is_none()) {
        snap.grades = Some(report);
    }
    snap.host = Some(portal.host().to_string());
    snap.last_synced = Some(now());
    store.save(&snap)?;
    Ok(snap)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::ClassSession;

    /// A signed-in SIS. `meanwhile` runs while the grades page is loading, as a tap in the app would.
    struct Fake<'a> {
        rows: Vec<ScheduleRow>,
        grades: Result<Vec<GradeRow>, Error>,
        meanwhile: Box<dyn Fn() + 'a>,
    }

    impl Pages for Fake<'_> {
        fn host(&self) -> &str {
            "sis8.pup.edu.ph"
        }
        async fn schedule(&self) -> Result<Vec<ScheduleRow>, Error> {
            Ok(self.rows.clone())
        }
        async fn grades(&self) -> Result<(Vec<GradeRow>, BTreeMap<String, String>), Error> {
            (self.meanwhile)();
            match &self.grades {
                Ok(rows) => Ok((rows.clone(), BTreeMap::new())),
                Err(e) => Err(Error::Network(e.to_string())),
            }
        }
    }

    fn class(code: &str) -> ScheduleRow {
        ScheduleRow { subject_code: code.into(), schedule_line: "1N - BSCS 1-1N - T/F 02:00PM-04:00PM/01:30PM-04:30PM".into(), ..Default::default() }
    }

    fn grade(code: &str) -> GradeRow {
        GradeRow { subject_code: code.into(), unit: "3.0".into(), final_grade: "1.25".into(), grade_status: "P".into(), ..Default::default() }
    }

    fn sis<'a>(rows: &[&str], grades: &[&str]) -> Fake<'a> {
        Fake { rows: rows.iter().map(|c| class(c)).collect(), grades: Ok(grades.iter().map(|c| grade(c)).collect()), meanwhile: Box::new(|| ()) }
    }

    fn sync(store: &Mutex<Store>, portal: &Fake) -> Snapshot {
        tokio::runtime::Builder::new_current_thread().build().unwrap().block_on(refresh(store, portal, None, || "100".into())).unwrap()
    }

    fn codes(s: &Snapshot) -> Vec<&str> {
        let mut v: Vec<_> = s.sessions.iter().map(|s| s.subject_code.as_str()).collect();
        v.dedup();
        v
    }

    fn graded(s: &Snapshot) -> Vec<&str> {
        s.grades.iter().flat_map(|g| &g.subjects).map(|g| g.subject_code.as_str()).collect()
    }

    #[test]
    fn c1_an_edit_made_during_a_sync_is_kept() {
        let store = Mutex::new(Store::in_memory().unwrap());
        sync(&store, &sis(&["COMP 001"], &["COMP 001"]));
        let mut portal = sis(&["COMP 001"], &["COMP 001"]);
        portal.meanwhile = Box::new(|| {
            let s = store.lock().unwrap();
            let mut snap = s.load().unwrap();
            snap.done.insert("own:1".into());
            snap.colors.insert("COMP 001".into(), "#c8102e".into());
            snap.sessions.push(ClassSession { subject_code: "GYM".into(), own: true, ..snap.sessions[0].clone() });
            s.save(&snap).unwrap();
        });
        let shown = sync(&store, &portal);
        let saved = store.lock().unwrap().load().unwrap();
        for s in [&shown, &saved] {
            assert!(s.done.contains("own:1"), "a deadline ticked during the sync stays ticked");
            assert_eq!(s.colors["COMP 001"], "#c8102e");
            assert_eq!(codes(s), ["COMP 001", "GYM"], "a class added during the sync stays");
        }
    }

    #[test]
    fn c2_an_empty_timetable_never_replaces_a_full_one() {
        let store = Mutex::new(Store::in_memory().unwrap());
        sync(&store, &sis(&["COMP 001", "MATH 101"], &["COMP 001"]));
        let snap = sync(&store, &sis(&[], &["COMP 001", "MATH 101"]));
        assert_eq!(codes(&snap), ["COMP 001", "MATH 101"], "the last schedule stays");
        assert_eq!(graded(&snap), ["COMP 001", "MATH 101"], "and the grades still come in");
        assert_eq!(codes(&sync(&store, &sis(&["PHYS 101"], &[]))), ["PHYS 101"], "new classes replace the old ones");
    }

    #[test]
    fn c2_an_empty_grades_page_keeps_the_last_grades() {
        let store = Mutex::new(Store::in_memory().unwrap());
        sync(&store, &sis(&["COMP 001"], &["COMP 001"]));
        assert_eq!(graded(&sync(&store, &sis(&["COMP 001"], &[]))), ["COMP 001"]);
    }

    #[test]
    fn a_first_sync_with_nothing_posted_is_empty_and_own_classes_stay() {
        let store = Mutex::new(Store::in_memory().unwrap());
        assert_eq!(codes(&sync(&store, &sis(&[], &[]))), [""; 0]);
        let gym = ClassSession { subject_code: "GYM".into(), own: true, ..schedule::parse(&[class("X")])[0].clone() };
        store.lock().unwrap().save(&Snapshot { sessions: vec![gym], ..Default::default() }).unwrap();
        assert_eq!(codes(&sync(&store, &sis(&["COMP 001"], &[]))), ["COMP 001", "GYM"]);
        assert_eq!(codes(&sync(&store, &sis(&[], &[]))), ["COMP 001", "GYM"]);
    }

    #[test]
    fn a_grades_page_that_fails_keeps_the_last_grades() {
        let store = Mutex::new(Store::in_memory().unwrap());
        sync(&store, &sis(&["COMP 001"], &["COMP 001"]));
        let mut portal = sis(&["MATH 101"], &[]);
        portal.grades = Err(Error::Network("down".into()));
        let snap = sync(&store, &portal);
        assert_eq!((codes(&snap), graded(&snap)), (vec!["MATH 101"], vec!["COMP 001"]));
    }
}
