//! The backup file (spec 047 C9, C10): what the student made, as JSON, built
//! from the data and never a copy of the store. No logins, tokens or SIS
//! snapshot. Not encrypted: the page says so before it's saved.

use crate::card::Card;
use crate::deadline::OwnDeadline;
use crate::exam_run::ExamRun;
use crate::grades::Goals;
use crate::notes::Note;
use crate::store::Snapshot;
#[cfg(feature = "store")]
use crate::store::{Store, StoreError};
use crate::study::{Deck, Stats};
use crate::study_log::{Days, Habit, StudyEvent};
use crate::syllabus::Plan;
use crate::today::{ClassInfo, Marks};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, BTreeSet};

pub const APP: &str = "intportal";
/// Bump when the file changes shape in a way an older app can't read.
pub const VERSION: u32 = 1;
/// A real backup is far smaller; anything bigger is refused before it's read.
pub const MAX_BYTES: usize = 25 * 1024 * 1024;
/// PBKDF2 rounds for `Owner`; slow on purpose, since a student number has little entropy.
const ROUNDS: u32 = 100_000;

/// Whose file this is: a salted slow hash of the student number, never the number.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Owner {
    pub salt: String,
    pub rounds: u32,
    pub hash: String,
}

fn hex(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}

/// PBKDF2-HMAC-SHA256, one 32-byte block (RFC 8018), on `sha2` alone.
fn pbkdf2(password: &[u8], salt: &[u8], rounds: u32) -> [u8; 32] {
    let mut key = [0u8; 64];
    if password.len() > 64 {
        key[..32].copy_from_slice(&Sha256::digest(password));
    } else {
        key[..password.len()].copy_from_slice(password);
    }
    let (mut inner, mut outer) = (Sha256::new(), Sha256::new());
    inner.update(key.map(|b| b ^ 0x36));
    outer.update(key.map(|b| b ^ 0x5c));
    let mac = |data: &[u8]| -> [u8; 32] {
        let mut i = inner.clone();
        i.update(data);
        let mut o = outer.clone();
        o.update(i.finalize());
        o.finalize().into()
    };
    let mut u = mac(&[salt, &1u32.to_be_bytes()].concat());
    let mut t = u;
    for _ in 1..rounds {
        u = mac(&u);
        t.iter_mut().zip(u).for_each(|(a, b)| *a ^= b);
    }
    t
}

/// The student number as the app compares it: letters and digits, upper case.
fn normal(student_number: &str) -> String {
    student_number.chars().filter(|c| c.is_ascii_alphanumeric()).map(|c| c.to_ascii_uppercase()).collect()
}

impl Owner {
    fn new(student_number: &str, salt: [u8; 16]) -> Owner {
        Owner { salt: hex(&salt), rounds: ROUNDS, hash: hex(&pbkdf2(normal(student_number).as_bytes(), &salt, ROUNDS)) }
    }

    fn is(&self, student_number: &str) -> bool {
        let salt: Option<Vec<u8>> = (0..self.salt.len() / 2).map(|i| u8::from_str_radix(self.salt.get(2 * i..2 * i + 2)?, 16).ok()).collect();
        // Only the rounds this version writes: a file can't pick a cost.
        self.rounds == ROUNDS && salt.is_some_and(|s| self.hash == hex(&pbkdf2(normal(student_number).as_bytes(), &s, ROUNDS)))
    }
}

/// Just enough to tell a newer file from a damaged one.
#[derive(Deserialize)]
struct Head {
    app: Option<String>,
    version: Option<u64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Backup {
    pub app: String,
    pub version: u32,
    /// Unix seconds the file was made.
    pub made: i64,
    pub student: Owner,
    pub notes: Vec<Note>,
    pub decks: Vec<Deck>,
    pub syllabus: BTreeMap<String, Plan>,
    pub goals: Goals,
    pub marks: Marks,
    pub colors: BTreeMap<String, String>,
    /// Links and descriptions by subject code (spec 030 C1).
    /// `None` in a file from before spec 030: restore then leaves the phone's alone.
    #[serde(default)]
    pub class_info: Option<BTreeMap<String, ClassInfo>>,
    pub own_deadlines: Vec<OwnDeadline>,
    /// Classes the student added (spec 061 C6). Synced ones never go in a file.
    #[serde(default)]
    pub own_classes: Vec<crate::model::ClassSession>,
    pub done: BTreeSet<String>,
    /// For an app from before the study log. This one reads it only when `study_days` is empty.
    pub study_stats: Stats,
    #[serde(default)]
    pub study_days: Days,
    #[serde(default)]
    pub study_events: Vec<StudyEvent>,
    /// `None` in a file from before 066: restore then leaves the phone's alone.
    #[serde(default)]
    pub study_bests: Option<BTreeMap<String, u32>>,
    #[serde(default)]
    pub habit: Option<Habit>,
    /// `None` in a file from before 067, the same way.
    #[serde(default)]
    pub exam_runs: Option<Vec<ExamRun>>,
    /// `None` in a file from before 069, the same way.
    #[serde(default)]
    pub card: Option<Card>,
    /// The webview's saved themes (`[{id, code}]`), handed in by the UI.
    #[serde(default)]
    pub themes: Vec<serde_json::Value>,
    /// Note photos, each with the note it belongs to (spec 046 C16).
    #[serde(default)]
    pub photos: Vec<BackupPhoto>,
}

/// One photo in the file: the JPEG (and its strip copy) as base64.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct BackupPhoto {
    pub note_key: String,
    pub w: u32,
    pub h: u32,
    pub created: i64,
    pub data: String,
    #[serde(default)]
    pub thumb: Option<String>,
}

/// What a restore would bring, for the student to read before agreeing.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Preview {
    pub made: i64,
    pub notes: usize,
    pub decks: usize,
    pub cards: usize,
    pub syllabus_pages: usize,
    pub own_deadlines: usize,
    pub themes: usize,
    pub photos: usize,
}

#[derive(Debug, PartialEq, thiserror::Error)]
pub enum BackupError {
    #[error("That file isn't a readable IntPortal backup.")]
    Damaged,
    #[error("That file is too big to be an IntPortal backup.")]
    TooBig,
    #[error("That backup is from a newer IntPortal. Update the app, then try again.")]
    Newer,
    #[error("Sign in first, then restore.")]
    SignedOut,
    #[error("That backup belongs to another student.")]
    OtherStudent,
}

impl Backup {
    #[cfg(feature = "store")]
    /// Builds the file from the store. `student` is the signed-in student number
    /// and `salt` is 16 random bytes, new for every file.
    pub fn make(store: &Store, student: &str, salt: [u8; 16], themes: Vec<serde_json::Value>, now: i64) -> Result<Backup, StoreError> {
        let Snapshot { sessions, marks, colors, class_info, goals, syllabus, own_deadlines, done, .. } = store.load()?;
        let study_days = store.study_days()?;
        let habit = store.habit()?;
        Ok(Backup {
            app: APP.into(),
            version: VERSION,
            made: now,
            student: Owner::new(student, salt),
            notes: store.notes()?,
            decks: store.decks()?,
            syllabus,
            goals,
            marks,
            colors,
            class_info: Some(class_info),
            own_deadlines,
            own_classes: sessions.into_iter().filter(|s| s.own).collect(),
            done,
            study_stats: crate::study_log::to_stats(&study_days, &habit),
            study_days,
            study_events: store.study_events()?,
            study_bests: Some(store.bests()?),
            habit: Some(habit),
            exam_runs: store.kept("exam_runs"),
            card: store.kept("card"),
            themes,
            photos: store.backup_photos()?,
        })
    }

    /// Reads a file's text. A newer version is told apart from a damaged file
    /// before the rest is read, since a newer file may have a shape this one can't.
    pub fn parse(text: &str) -> Result<Backup, BackupError> {
        if text.len() > MAX_BYTES {
            return Err(BackupError::TooBig);
        }
        let head: Head = serde_json::from_str(text).map_err(|_| BackupError::Damaged)?;
        if head.app.as_deref() != Some(APP) {
            return Err(BackupError::Damaged);
        }
        match head.version {
            Some(n) if n > u64::from(VERSION) => return Err(BackupError::Newer),
            Some(n) if n >= 1 => {}
            _ => return Err(BackupError::Damaged),
        }
        serde_json::from_str(text).map_err(|_| BackupError::Damaged)
    }

    /// Whose file this is, against the signed-in student (`None`: nobody).
    pub fn check(&self, signed_in: Option<&str>) -> Result<(), BackupError> {
        match signed_in {
            None => Err(BackupError::SignedOut),
            Some(n) if self.student.is(n) => Ok(()),
            Some(_) => Err(BackupError::OtherStudent),
        }
    }

    pub fn preview(&self) -> Preview {
        Preview {
            made: self.made,
            notes: self.notes.len(),
            decks: self.decks.len(),
            cards: self.decks.iter().map(|d| d.cards.len()).sum(),
            syllabus_pages: self.syllabus.len(),
            own_deadlines: self.own_deadlines.len(),
            themes: self.themes.len(),
            photos: self.photos.len(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::study_log::{answered, streak};
    use crate::today::{Date, Mark};

    const ME: &str = "2023-00123-MN-0";

    fn filled() -> Store {
        let s = Store::in_memory().unwrap();
        let mut snap = Snapshot::default();
        snap.own_deadlines.push(OwnDeadline { id: "own1".into(), title: "Essay".into(), subject: Some("A".into()), kind: crate::syllabus::Kind::Project, date: Date::new(2026, 12, 1) });
        snap.done.insert("own:own1".into());
        snap.done.insert("mab:7".into());
        snap.colors.insert("A".into(), "#3b82f6".into());
        snap.goals.target_gpa = Some(1.5);
        snap.class_info.insert("A".into(), ClassInfo { link: Some("https://zoom.us/j/1".into()), about: Some("Room B".into()) });
        snap.marks.mode.set("A-1-0-60", None, Some(Mark::Online));
        snap.syllabus.insert("A".into(), Plan { target: Some(90.0), ..Default::default() });
        snap.host = Some("sis8.pup.edu.ph".into());
        snap.last_synced = Some("2026-11-01T00:00:00Z".into());
        s.save(&snap).unwrap();
        s.set_note("note:a", "Trees", Some("T"), 5).unwrap();
        s.set_note_subject("note:a", Some("A")).unwrap();
        s.set_note_pin("note:a", true).unwrap();
        s.save_deck(&Deck { id: "d".into(), name: "D".into(), subject: None, cards: vec![] }).unwrap();
        for n in 1..=4 {
            s.answer(None, answered("1", Date::new(2026, 12, n))).unwrap();
        }
        s.beat("d", 140).unwrap();
        s.save_habit(&Habit { goal: 20, ..Default::default() }).unwrap();
        s.save_exam_runs(&[exam_run()]).unwrap();
        s.save_card(&card()).unwrap();
        s
    }

    fn exam_run() -> ExamRun {
        ExamRun { deadline: "own:own1".into(), date: Date::new(2026, 12, 9), decks: vec!["d".into()], asked: None, after: None }
    }

    fn card() -> Card {
        let day = Date::new(2026, 12, 9);
        Card { nick: "Isko".into(), owned: vec![crate::card::Owned { item: "plain".into(), price: 50, day }], ..Default::default() }
    }

    fn file(s: &Store) -> String {
        serde_json::to_string(&Backup::make(s, ME, [7; 16], vec![serde_json::json!({"id": "t", "code": "x"})], 9).unwrap()).unwrap()
    }

    #[test]
    fn c9_backup_has_no_logins() {
        let s = filled();
        s.save_mabini(&crate::mabini::MabiniData { last_synced: Some(5), ..Default::default() }).unwrap();
        let text = file(&s);
        let v: serde_json::Value = serde_json::from_str(&text).unwrap();
        let keys: Vec<&str> = v.as_object().unwrap().keys().map(String::as_str).collect();
        let allowed = ["app", "card", "class_info", "colors", "decks", "done", "exam_runs", "goals", "habit", "made", "marks", "notes", "own_classes", "own_deadlines", "photos", "student", "study_bests", "study_days", "study_events", "study_stats", "syllabus", "themes", "version"];
        assert_eq!(keys, allowed, "a new field in the file has to be added here on purpose");
        for secret in [ME, "password", "birth", "token", "keychain", "sis8.pup.edu.ph", "last_synced", "sessions", "grades", "mabini"] {
            assert!(!text.to_lowercase().contains(&secret.to_lowercase()), "backup mentions {secret}");
        }
    }

    #[test]
    fn c9_backup_keeps_own_deadlines_and_done() {
        let b = Backup::parse(&file(&filled())).unwrap();
        assert_eq!((b.own_deadlines.len(), b.done.contains("own:own1")), (1, true));
        assert_eq!((b.notes[0].subject.as_deref(), b.notes[0].pinned), (Some("A"), true));
        assert_eq!(b.study_stats.streak, 4);
        assert_eq!(b.photos.len(), 0);
    }

    /// 066 C23: a file from before the study log has only `study_stats`.
    #[test]
    fn c23_an_old_file_brings_its_streak() {
        let mut v: serde_json::Value = serde_json::from_str(&file(&filled())).unwrap();
        let o = v.as_object_mut().unwrap();
        o.remove("study_days");
        o.remove("study_events");
        o.remove("study_bests");
        o.remove("habit");
        o.remove("exam_runs");
        o.remove("card");
        o.insert("study_stats".into(), serde_json::json!({ "streak": 60, "last_day": "2026-12-04", "reviews_today": 2, "total_reviews": 900 }));
        let s = Store::in_memory().unwrap();
        s.answer(None, answered("9", Date::new(2026, 12, 20))).unwrap();
        s.beat("d", 140).unwrap();
        s.save_habit(&Habit { goal: 30, ..Default::default() }).unwrap();
        s.save_exam_runs(&[exam_run()]).unwrap();
        s.save_card(&card()).unwrap();
        s.restore(&Backup::parse(&v.to_string()).unwrap()).unwrap();
        let days = s.study_days().unwrap();
        assert_eq!((streak(&days, &Habit::default(), Date::new(2026, 12, 4)).days, days.len()), (60, 61), "and the phone's own days are replaced; one more holds the older reviews");
        assert!(s.study_events().unwrap().is_empty());
        assert_eq!((s.bests().unwrap()["d"], s.habit().unwrap().goal, s.exam_runs().unwrap().len(), s.card().unwrap()), (140, 30, 1, card()), "a file that says nothing about them leaves the phone's alone");
    }

    #[test]
    fn a_file_from_before_the_first_run_or_card_leaves_the_phones_alone() {
        let s = Store::in_memory().unwrap();
        let early = Backup::parse(&file(&s)).unwrap();
        s.save_exam_runs(&[exam_run()]).unwrap();
        s.save_card(&card()).unwrap();
        s.restore(&early).unwrap();
        assert_eq!((s.exam_runs().unwrap(), s.card().unwrap()), (vec![exam_run()], card()));
    }

    #[test]
    fn c10_round_trip() {
        let a = filled();
        let b = Backup::parse(&file(&a)).unwrap();
        b.check(Some(" 2023-00123-mn-0 ")).unwrap();
        let fresh = Store::in_memory().unwrap();
        fresh.set_note("note:old", "gone", None, 1).unwrap();
        let mut theirs = fresh.load().unwrap();
        theirs.done.extend(["mab:9".to_string(), "own:stale".to_string()]);
        fresh.save(&theirs).unwrap();
        fresh.restore(&b).unwrap();
        let (x, y) = (a.load().unwrap(), fresh.load().unwrap());
        assert_eq!((&x.marks, &x.colors, &x.class_info, &x.goals, &x.syllabus, &x.own_deadlines), (&y.marks, &y.colors, &y.class_info, &y.goals, &y.syllabus, &y.own_deadlines));
        let done: Vec<&str> = y.done.iter().map(String::as_str).collect();
        assert_eq!(done, ["mab:9", "own:own1"], "eMabini Done marks stay, own ones come from the file");
        assert_eq!((a.notes().unwrap(), a.decks().unwrap(), a.study_days().unwrap(), a.study_events().unwrap(), a.bests().unwrap(), a.habit().unwrap()), (fresh.notes().unwrap(), fresh.decks().unwrap(), fresh.study_days().unwrap(), fresh.study_events().unwrap(), fresh.bests().unwrap(), fresh.habit().unwrap()));
        assert_eq!((fresh.exam_runs().unwrap(), fresh.card().unwrap()), (vec![exam_run()], card()));
        assert_eq!(y.class_info.len(), 1, "030 C1 info comes back");
        assert_eq!(y.host, None, "SIS data isn't restored");
        assert_eq!(b.preview().notes, 1);
        assert_eq!(b.preview().themes, 1);
    }

    #[test]
    fn c10_old_backup_keeps_the_phones_class_info() {
        let mut v: serde_json::Value = serde_json::from_str(&file(&filled())).unwrap();
        v.as_object_mut().unwrap().remove("class_info");
        let old = Backup::parse(&v.to_string()).unwrap();
        assert_eq!(old.class_info, None);
        let phone = filled();
        phone.restore(&old).unwrap();
        assert_eq!(phone.load().unwrap().class_info.len(), 1);
    }

    #[test]
    fn c10_bad_class_link_in_a_backup_changes_nothing() {
        let s = filled();
        let before = s.load().unwrap();
        let mut b = Backup::parse(&file(&s)).unwrap();
        b.class_info.as_mut().unwrap().insert("B".into(), ClassInfo { link: Some("http://x.example".into()), about: None });
        b.colors.clear();
        assert!(s.restore(&b).is_err());
        assert_eq!(before, s.load().unwrap());
    }

    #[test]
    fn c10_newer_version_refused() {
        let text = file(&filled()).replacen("\"version\":1", "\"version\":2", 1);
        assert_eq!(Backup::parse(&text), Err(BackupError::Newer));
        assert_eq!(Backup::parse(r#"{"app":"intportal","version":2,"future":true}"#), Err(BackupError::Newer));
    }

    #[test]
    fn c10_bad_backup_changes_nothing() {
        let s = filled();
        let before = (s.load().unwrap(), s.notes().unwrap(), s.decks().unwrap());
        let good = file(&s);
        for bad in [good[..good.len() / 2].to_string(), "not json".into(), r#"{"app":"other","version":1}"#.into(), good.replace("\"notes\":[", "\"notes\":{")] {
            assert_eq!(Backup::parse(&bad), Err(BackupError::Damaged));
        }
        // A restore that fails part way (a duplicate note key) rolls back whole.
        let mut dup = Backup::parse(&good).unwrap();
        dup.notes.push(dup.notes[0].clone());
        dup.colors.clear();
        assert!(s.restore(&dup).is_err());
        assert_eq!(before, (s.load().unwrap(), s.notes().unwrap(), s.decks().unwrap()));
    }

    #[test]
    fn c10_oversize_file_refused_and_owner_is_salted() {
        assert_eq!(Backup::parse(&" ".repeat(MAX_BYTES + 1)), Err(BackupError::TooBig));
        let (a, b) = (Owner::new(ME, [1; 16]), Owner::new(ME, [2; 16]));
        assert_ne!(a.hash, b.hash);
        assert!(a.is(ME) && !a.is("2023-00124-MN-0"));
        // RFC 7914 section 11 vector for PBKDF2-HMAC-SHA256: ("passwd", "salt", c = 1).
        assert_eq!(hex(&pbkdf2(b"passwd", b"salt", 1))[..16], *"55ac046e56e3089f");
    }

    #[test]
    fn c10_other_students_backup_refused() {
        let b = Backup::parse(&file(&filled())).unwrap();
        assert_eq!(b.check(Some("2023-00124-MN-0")), Err(BackupError::OtherStudent));
        assert_eq!(b.check(None), Err(BackupError::SignedOut));
    }

    #[test]
    fn photos_survive_a_backup_round_trip_and_a_refused_restore_leaves_them() {
        let s = filled();
        s.set_note("note:a", "words", None, 400).unwrap();
        let p = s.add_photo("note:a", &crate::store::NewPhoto { w: 4, h: 3, bytes: &[1, 2, 3] }, None, None, 500).unwrap();
        s.set_photo_thumb(p.id, &[9]).unwrap();
        let b = Backup::parse(&file(&s)).unwrap();
        assert_eq!(b.photos.len(), s.photos("note:a").unwrap().len());
        assert_eq!(b.preview().photos, b.photos.len());
        let fresh = Store::in_memory().unwrap();
        fresh.restore(&b).unwrap();
        let got = fresh.photos("note:a").unwrap();
        assert_eq!(got.len(), b.photos.len());
        assert_eq!(fresh.photo_bytes(got.last().unwrap().id).unwrap(), [1, 2, 3]);
        assert_eq!(fresh.photo_thumb(got.last().unwrap().id).unwrap(), [9]);
        // A photo the file can't decode refuses the whole restore: nothing changes.
        let mut bad = b.clone();
        bad.photos[0].data = "!!!".into();
        let before = (fresh.photos("note:a").unwrap(), fresh.notes().unwrap());
        assert!(fresh.restore(&bad).is_err());
        assert_eq!((fresh.photos("note:a").unwrap(), fresh.notes().unwrap()), before);
        assert!(fresh.space().unwrap().photos >= 3);
    }

    #[test]
    fn a_hand_edited_restore_keeps_the_apps_limits() {
        let s = filled();
        s.set_note("note:a", "words", None, 400).unwrap();
        let mut b = Backup::parse(&file(&s)).unwrap();
        let mut odd = b.notes[0].clone();
        odd.key = "../../evil".into();
        b.notes.push(odd);
        s.add_photo("note:a", &crate::store::NewPhoto { w: 1, h: 1, bytes: &[1] }, None, None, 500).unwrap();
        let photo = Backup::parse(&file(&s)).unwrap().photos.into_iter().find(|p| p.note_key == "note:a").unwrap();
        b.photos = vec![photo; 30];
        b.colors.insert("A".into(), "red; background: url(x)".into());
        b.colors.insert("B".into(), "var(--s3)".into());
        b.colors.insert("C".into(), "#3B82F6".into());
        let fresh = Store::in_memory().unwrap();
        fresh.restore(&b).unwrap();
        assert!(fresh.notes().unwrap().iter().all(|n| crate::notes::is_known_key(&n.key)));
        assert_eq!(fresh.photos("note:a").unwrap().len() as i64, crate::store::MAX_PHOTOS);
        let colors = fresh.load().unwrap().colors;
        assert!(!colors.contains_key("A"));
        assert_eq!((colors["B"].as_str(), colors["C"].as_str()), ("var(--s3)", "#3B82F6"));
    }

    #[test]
    fn c11_space_counts_notes_and_decks() {
        let sp = filled().space().unwrap();
        assert_eq!((sp.notes, sp.photos), (6, 0));
        assert!(sp.decks > 0 && sp.other > 0);
    }
}
