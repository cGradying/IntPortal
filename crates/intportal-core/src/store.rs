//! Everything the app keeps on the device, in one SQLite file (ADR-0002),
//! encrypted with SQLCipher under a key the shell keeps in the keychain.
//! One JSON value per key: the data is small and read whole.

use crate::backup::Backup;
use crate::card::Card;
use crate::exam_run::ExamRun;
use crate::grades::{GradeReport, Goals};
use crate::model::ClassSession;
use crate::notes::Note;
use crate::quests::{self, Board};
use crate::study::{Deck, Stats};
use crate::study_log::{self, DayTotal, Days, Habit, Left, StudyEvent};
use crate::syllabus::Plan;
use crate::today::{ClassInfo, Date, Marks};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
#[cfg(feature = "store")]
use rusqlite::{params, Connection, ErrorCode, OptionalExtension};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use std::cell::RefCell;
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

/// What every screen reads, loaded in one go so the first frame already has
/// the week in it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Snapshot {
    pub sessions: Vec<ClassSession>,
    pub grades: Option<GradeReport>,
    pub history: Vec<GradeReport>,
    pub marks: Marks,
    /// Subject code to a CSS colour.
    pub colors: BTreeMap<String, String>,
    #[serde(default)]
    pub goals: Goals,
    /// Subject code to its syllabus plan.
    #[serde(default)]
    pub syllabus: BTreeMap<String, Plan>,
    /// What the student wrote about a class, by subject code (spec 030 C1).
    #[serde(default)]
    pub class_info: BTreeMap<String, ClassInfo>,
    /// The host that last proved good, tried first next time.
    pub host: Option<String>,
    /// RFC 3339, written by the shell.
    pub last_synced: Option<String>,
    /// Deadlines the student added (spec 041).
    #[serde(default)]
    pub own_deadlines: Vec<crate::deadline::OwnDeadline>,
    /// Deadline ids marked done on this phone: eMabini and own ones (041 C5).
    #[serde(default)]
    pub done: std::collections::BTreeSet<String>,
    /// The school's name in own schedule mode (spec 061 C7).
    #[serde(default)]
    pub school: Option<String>,
}

/// The file one student's data lives in. Each student number gets its own,
/// so a second student signing in on the same phone never sees (or wipes)
/// the first one's notes. The name hides the number (FNV-1a), it doesn't
/// protect it; the store's own encryption does that.
pub fn account_file(student_number: &str) -> String {
    format!("account-{}.sqlite", student_hash(student_number))
}

/// The same hash on its own, what a backup file carries to say whose it is.
fn student_hash(student_number: &str) -> String {
    let key: String = student_number.chars().filter(|c| c.is_ascii_alphanumeric()).map(|c| c.to_ascii_uppercase()).collect();
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in key.bytes() {
        h = (h ^ u64::from(b)).wrapping_mul(0x100_0000_01b3);
    }
    format!("{h:016x}")
}

/// Bytes by kind, for Backup and data. The AI model's file isn't here: it has its own card.
#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize)]
pub struct Space {
    pub notes: u64,
    pub photos: u64,
    pub decks: u64,
    /// Schedule, grades, syllabus pages, search index, chat and the rest.
    pub other: u64,
}

/// One message of the LAR chat.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Turn {
    pub role: String,
    pub text: String,
    pub at: i64,
    pub ask: bool,
    /// What LAR's answer drew on, shown as chips under it (spec 020 C2).
    pub sources: Vec<TurnSource>,
}

/// A note, deck (`card:<id>`) or syllabus (`plan:<code>`) an answer drew on.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TurnSource {
    pub key: String,
    pub title: String,
}

/// Something the AI can search: a note, a deck's cards or a subject's syllabus.
/// `key` is `note:`/`class:`/`day:` for notes, `card:<deck id>` or `plan:<code>`.
/// `stamp` changes when the text does: a note's edit time, else a hash of the text.
#[derive(Debug, Clone, PartialEq)]
pub struct Source {
    pub key: String,
    pub title: String,
    pub text: String,
    pub stamp: i64,
}

/// FNV-1a, as a change marker for text that has no edit time.
#[cfg(feature = "store")]
fn stamp_of(text: &str) -> i64 {
    text.bytes().fold(0xcbf2_9ce4_8422_2325_u64, |h, b| (h ^ u64::from(b)).wrapping_mul(0x100_0000_01b3)) as i64
}

#[cfg(feature = "store")]
const UPSERT: &str = "INSERT INTO kv (key, json) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET json = excluded.json";
const PUT_DAY: &str = "INSERT INTO study_days (day, json) VALUES (?1, ?2) ON CONFLICT(day) DO UPDATE SET json = excluded.json";
const PUT_EVENT: &str = "INSERT OR IGNORE INTO study_events (id, day, deck, card, json) VALUES (?1, ?2, ?3, ?4, ?5)";

#[cfg(feature = "store")]
/// Adds days that aren't there yet. A study day already here knows more than an old total does; one that
/// didn't count yet keeps what it earned and takes the credit.
fn put_days(db: &Connection, days: &Days) -> Result<(), StoreError> {
    for (day, total) in days {
        let day = day.to_string();
        let total = match day_total(db, &day)? {
            Some(here) if here.studied || !total.studied => continue,
            Some(here) => DayTotal { studied: true, answers: here.answers.max(total.answers), cards: here.cards.max(total.cards), old: here.old.max(total.old), ..here },
            None => total.clone(),
        };
        db.execute(PUT_DAY, params![day, serde_json::to_string(&total)?])?;
    }
    Ok(())
}

#[cfg(feature = "store")]
/// One day's total, or none when it isn't there or can't be read.
fn day_total(db: &Connection, day: &str) -> Result<Option<DayTotal>, StoreError> {
    let json: Option<String> = db.query_row("SELECT json FROM study_days WHERE day = ?1", [day], |r| r.get(0)).optional()?;
    Ok(json.and_then(|j| serde_json::from_str(&j).ok()))
}

#[cfg(feature = "store")]
pub struct Store {
    db: Connection,
    /// The snapshot as last read or saved. Every command asks for it, so reading twelve rows and
    /// parsing them each time was most of a command's cost. Anything that writes those rows
    /// outside `save` must call `forget`.
    // ponytail: `load` hands out a clone; share it behind an `Arc` if a profile ever shows the copy.
    cache: RefCell<Option<Snapshot>>,
}

/// A note holds at most this many photos (046 C15a).
pub const MAX_PHOTOS: i64 = 20;

/// A subject colour the app sets: one of its six swatches, or a `#rrggbb` from older versions.
pub fn is_color(c: &str) -> bool {
    let hex = c.len() == 7 && c.starts_with('#') && c[1..].bytes().all(|b| b.is_ascii_hexdigit());
    let swatch = c.len() == 9 && c.starts_with("var(--s") && c.ends_with(')') && matches!(c.as_bytes()[7], b'1'..=b'6');
    hex || swatch
}

/// A photo on its way in.
pub struct NewPhoto<'a> {
    pub w: u32,
    pub h: u32,
    pub bytes: &'a [u8],
}

/// One photo's row, without its bytes.
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct Photo {
    pub id: i64,
    pub w: u32,
    pub h: u32,
    pub created: i64,
}

/// What LAR may change in a note, once the student taps Apply (spec 062 C13).
#[derive(Debug, Clone, PartialEq)]
pub enum LarChange {
    Text(String),
    Title(String),
    Subject(Option<String>),
    Delete,
}

#[cfg(feature = "store")]
#[derive(Debug, thiserror::Error)]
pub enum StoreError {
    #[error(transparent)]
    Sql(#[from] rusqlite::Error),
    #[error(transparent)]
    Json(#[from] serde_json::Error),
    #[error(transparent)]
    Io(#[from] std::io::Error),
    /// The file is encrypted under a different key, or isn't a database.
    #[error("This store can't be opened with this phone's key.")]
    Locked,
    #[error("That note isn't saved yet.")]
    NoSuchNote,
    #[error("Only a freeform note can change subject.")]
    SubjectIsFixed,
    #[error("A note holds up to 20 photos.")]
    TooManyPhotos,
    #[error("This note has photos. Delete it from the note itself.")]
    HasPhotos,
    #[error("There's nothing to undo.")]
    NothingToUndo,
}

/// `CREATE TABLE IF NOT EXISTS` leaves a store's existing table alone, so
/// columns added later are added here. A blind ALTER fails on the second open,
/// so each is checked first. A failure is an ordinary error, never `Locked`:
/// the shell moves a Locked store aside, which would look like a wipe.
#[cfg(feature = "store")]
fn add_note_columns(db: &Connection) -> rusqlite::Result<()> {
    let have: Vec<String> = db.prepare("PRAGMA table_info(notes)")?.query_map([], |r| r.get(1))?.collect::<Result<_, _>>()?;
    for (name, column) in [("subject", "subject TEXT"), ("pinned", "pinned INTEGER NOT NULL DEFAULT 0")] {
        if !have.iter().any(|h| h == name) {
            db.execute_batch(&format!("ALTER TABLE notes ADD COLUMN {column};"))?;
        }
    }
    // A chat from before chips were kept has no sources column.
    let turns: Vec<String> = db.prepare("PRAGMA table_info(turns)")?.query_map([], |r| r.get(1))?.collect::<Result<_, _>>()?;
    if !turns.iter().any(|h| h == "sources") {
        db.execute_batch("ALTER TABLE turns ADD COLUMN sources TEXT;")?;
    }
    Ok(())
}

/// Opens with the key and proves it by reading the schema.
#[cfg(feature = "store")]
fn keyed(path: &Path, key: &str) -> rusqlite::Result<Connection> {
    let db = Connection::open(path)?;
    db.execute_batch(&format!("PRAGMA key = \"{key}\";"))?;
    readable(&db)?;
    Ok(db)
}

#[cfg(feature = "store")]
fn readable(db: &Connection) -> rusqlite::Result<()> {
    db.query_row("SELECT count(*) FROM sqlite_master", [], |_| Ok(()))
}

#[cfg(feature = "store")]
fn not_a_database(e: &rusqlite::Error) -> bool {
    matches!(e, rusqlite::Error::SqliteFailure(f, _) if f.code == ErrorCode::NotADatabase)
}

/// Rewrites a plain store as an encrypted copy beside it, then swaps the
/// copy in with one rename. A crash before the rename leaves the plain file
/// whole, and the next open starts over.
#[cfg(feature = "store")]
fn encrypt_in_place(path: &Path, key: &str) -> Result<(), StoreError> {
    let mut enc = path.as_os_str().to_owned();
    enc.push(".enc");
    let enc = PathBuf::from(enc);
    if enc.exists() {
        std::fs::remove_file(&enc)?;
    }
    {
        let plain = Connection::open(path)?;
        plain.execute(&format!("ATTACH DATABASE ?1 AS enc KEY \"{key}\""), [enc.to_string_lossy()])?;
        plain.query_row("SELECT sqlcipher_export('enc')", [], |_| Ok(()))?;
        plain.execute_batch("DETACH DATABASE enc;")?;
    }
    std::fs::File::open(&enc)?.sync_all()?;
    std::fs::rename(&enc, path)?;
    Ok(())
}

#[cfg(feature = "store")]
impl Store {
    /// Opens this student's store with their 32-byte key. A store from
    /// before encryption is encrypted in place first.
    pub fn open(path: &Path, key: &[u8; 32]) -> Result<Store, StoreError> {
        let hex: String = key.iter().map(|b| format!("{b:02x}")).collect();
        let key = format!("x'{hex}'");
        match keyed(path, &key) {
            Ok(db) => Store::init(db),
            Err(e) if not_a_database(&e) => {
                if readable(&Connection::open(path)?).is_err() {
                    return Err(StoreError::Locked);
                }
                encrypt_in_place(path, &key)?;
                Store::init(keyed(path, &key)?)
            }
            Err(e) => Err(e.into()),
        }
    }

    /// Unencrypted, for targets with no keychain to hold a key yet.
    // ponytail: Android stays plain until the Keystore lands with #15.
    pub fn open_plain(path: &Path) -> Result<Store, StoreError> {
        Store::init(Connection::open(path)?)
    }

    pub fn in_memory() -> Result<Store, StoreError> {
        Store::init(Connection::open_in_memory()?)
    }

    fn init(db: Connection) -> Result<Store, StoreError> {
        db.execute_batch(
            "PRAGMA secure_delete = ON;
             CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, json TEXT NOT NULL);
             CREATE TABLE IF NOT EXISTS notes (key TEXT PRIMARY KEY, text TEXT NOT NULL, title TEXT, updated INTEGER NOT NULL);
             CREATE TABLE IF NOT EXISTS decks (id TEXT PRIMARY KEY, json TEXT NOT NULL);
             CREATE TABLE IF NOT EXISTS chunks (note_key TEXT NOT NULL, n INTEGER NOT NULL, text TEXT NOT NULL, vec BLOB NOT NULL, note_updated INTEGER NOT NULL, model TEXT NOT NULL, PRIMARY KEY (note_key, n));
             CREATE TABLE IF NOT EXISTS turns (id INTEGER PRIMARY KEY AUTOINCREMENT, role TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, ask INTEGER NOT NULL);
             CREATE TABLE IF NOT EXISTS photos (id INTEGER PRIMARY KEY AUTOINCREMENT, note_key TEXT NOT NULL, w INTEGER NOT NULL, h INTEGER NOT NULL, created INTEGER NOT NULL, bytes BLOB NOT NULL, thumb BLOB);
             CREATE INDEX IF NOT EXISTS photos_note ON photos (note_key);
             CREATE TABLE IF NOT EXISTS note_undo (key TEXT PRIMARY KEY, text TEXT NOT NULL, title TEXT, subject TEXT, pinned INTEGER NOT NULL, updated INTEGER NOT NULL);
             CREATE TABLE IF NOT EXISTS study_events (id TEXT PRIMARY KEY, day TEXT NOT NULL, deck TEXT NOT NULL, card TEXT NOT NULL, json TEXT NOT NULL);
             CREATE INDEX IF NOT EXISTS study_events_day ON study_events (day, deck, card);
             CREATE TABLE IF NOT EXISTS study_days (day TEXT PRIMARY KEY, json TEXT NOT NULL);",
        )?;
        add_note_columns(&db)?;
        let store = Store { db, cache: RefCell::new(None) };
        store.move_old_stats()?;
        Ok(store)
    }

    /// The streak kept before the study log moves into it, once (spec 066 C23). A row that can't be read
    /// stays where it is: it must not keep the store from opening.
    fn move_old_stats(&self) -> Result<(), StoreError> {
        let Ok(Some(old)) = self.get::<Stats>("study_stats") else { return Ok(()) };
        let tx = self.db.unchecked_transaction()?;
        put_days(&tx, &study_log::from_stats(&old))?;
        tx.execute("DELETE FROM kv WHERE key = 'study_stats'", [])?;
        Ok(tx.commit()?)
    }

    fn get<T: DeserializeOwned>(&self, key: &str) -> Result<Option<T>, StoreError> {
        let json: Option<String> =
            self.db.query_row("SELECT json FROM kv WHERE key = ?1", [key], |r| r.get(0)).optional()?;
        Ok(json.map(|j| serde_json::from_str(&j)).transpose()?)
    }

    /// For small choices the app can do without: one that can't be read counts as never made.
    fn get_or_default<T: DeserializeOwned + Default>(&self, key: &str) -> Result<T, StoreError> {
        match self.get(key) {
            Err(StoreError::Json(_)) => Ok(T::default()),
            other => Ok(other?.unwrap_or_default()),
        }
    }

    fn put<T: Serialize>(&self, key: &str, value: &T) -> Result<(), StoreError> {
        self.db.execute(UPSERT, params![key, serde_json::to_string(value)?])?;
        Ok(())
    }

    pub fn load(&self) -> Result<Snapshot, StoreError> {
        if let Some(snap) = &*self.cache.borrow() {
            return Ok(snap.clone());
        }
        let snap = Snapshot {
            sessions: self.get("sessions")?.unwrap_or_default(),
            grades: self.get::<Option<_>>("grades")?.flatten(),
            history: self.get("history")?.unwrap_or_default(),
            marks: self.get("marks")?.unwrap_or_default(),
            colors: self.get("colors")?.unwrap_or_default(),
            goals: self.get("goals")?.unwrap_or_default(),
            class_info: self.get("class_info")?.unwrap_or_default(),
            syllabus: self.get("syllabus")?.unwrap_or_default(),
            host: self.get::<Option<_>>("host")?.flatten(),
            last_synced: self.get::<Option<_>>("last_synced")?.flatten(),
            own_deadlines: self.get("own_deadlines")?.unwrap_or_default(),
            done: self.get("done")?.unwrap_or_default(),
            school: self.get::<Option<_>>("school")?.flatten(),
        };
        *self.cache.borrow_mut() = Some(snap.clone());
        Ok(snap)
    }

    /// Writes the parts of `s` that differ from what is stored, all or nothing.
    pub fn save(&self, s: &Snapshot) -> Result<(), StoreError> {
        let old = self.load()?;
        let tx = self.db.unchecked_transaction()?;
        macro_rules! put_changed {
            ($($field:ident),*) => {$(
                if s.$field != old.$field {
                    tx.execute(UPSERT, params![stringify!($field), serde_json::to_string(&s.$field)?])?;
                }
            )*};
        }
        put_changed!(sessions, grades, history, marks, colors, goals, class_info, syllabus, host, last_synced, own_deadlines, done, school);
        tx.commit()?;
        *self.cache.borrow_mut() = Some(s.clone());
        Ok(())
    }

    /// Drops the remembered snapshot, after its rows were written some other way.
    fn forget(&self) {
        *self.cache.borrow_mut() = None;
    }

    /// Every note, the latest edit first.
    pub fn notes(&self) -> Result<Vec<Note>, StoreError> {
        let mut q = self.db.prepare("SELECT key, text, title, updated, subject, pinned, (SELECT COUNT(*) FROM photos WHERE note_key = key) FROM notes ORDER BY updated DESC, key")?;
        let rows = q.query_map([], |r| Ok(Note { key: r.get(0)?, text: r.get(1)?, title: r.get(2)?, updated: r.get(3)?, subject: r.get(4)?, pinned: r.get(5)?, photos: r.get(6)? }))?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    /// Saves one note. Blank text deletes it, so an emptied note doesn't
    /// linger in the list, unless it has photos: then the row stays with no
    /// text and no AI chunks (046 C17c). `title` empty keeps the one already stored.
    pub fn set_note(&self, key: &str, text: &str, title: Option<&str>, now: i64) -> Result<(), StoreError> {
        // The student's own edit: LAR's change can no longer be undone over it (spec 062 C14).
        self.db.execute("DELETE FROM note_undo WHERE key = ?1", [key])?;
        if text.trim().is_empty() {
            let tx = self.db.unchecked_transaction()?;
            let photos: i64 = tx.query_row("SELECT COUNT(*) FROM photos WHERE note_key = ?1", [key], |r| r.get(0))?;
            if photos > 0 {
                tx.execute("UPDATE notes SET text = '', updated = ?2 WHERE key = ?1", params![key, now])?;
            } else {
                tx.execute("DELETE FROM notes WHERE key = ?1", [key])?;
            }
            tx.execute("DELETE FROM chunks WHERE note_key = ?1", [key])?;
            tx.commit()?;
        } else {
            self.db.execute(
                "INSERT INTO notes (key, text, title, updated) VALUES (?1, ?2, ?3, ?4)
                 ON CONFLICT(key) DO UPDATE SET text = excluded.text, title = COALESCE(excluded.title, notes.title), updated = excluded.updated",
                params![key, text, title, now],
            )?;
        }
        Ok(())
    }

    /// A change LAR made, which the student confirmed (spec 062 C14). The note as it was is kept, so
    /// `undo_lar` can put it back until the student edits the note. Only LAR's last change is kept.
    pub fn lar_change(&self, key: &str, change: &LarChange, now: i64) -> Result<(), StoreError> {
        if let LarChange::Delete = change {
            let photos: i64 = self.db.query_row("SELECT COUNT(*) FROM photos WHERE note_key = ?1", [key], |r| r.get(0))?;
            if photos > 0 {
                return Err(StoreError::HasPhotos);
            }
        }
        let tx = self.db.unchecked_transaction()?;
        let kept = tx.execute("INSERT OR REPLACE INTO note_undo (key, text, title, subject, pinned, updated) SELECT key, text, title, subject, pinned, updated FROM notes WHERE key = ?1", [key])?;
        if kept == 0 {
            return Err(StoreError::NoSuchNote);
        }
        match change {
            LarChange::Text(t) => {
                tx.execute("UPDATE notes SET text = ?2, updated = ?3 WHERE key = ?1", params![key, t, now])?;
                tx.execute("DELETE FROM chunks WHERE note_key = ?1", [key])?; // search reads the new words
            }
            LarChange::Title(t) => drop(tx.execute("UPDATE notes SET title = ?2, updated = ?3 WHERE key = ?1", params![key, t, now])?),
            LarChange::Subject(s) => {
                if !key.starts_with("note:") {
                    return Err(StoreError::SubjectIsFixed);
                }
                tx.execute("UPDATE notes SET subject = ?2 WHERE key = ?1", params![key, s.as_deref().map(str::trim).filter(|s| !s.is_empty())])?;
            }
            LarChange::Delete => {
                for table in ["notes WHERE key", "chunks WHERE note_key"] {
                    tx.execute(&format!("DELETE FROM {table} = ?1"), [key])?;
                }
            }
        }
        tx.commit()?;
        Ok(())
    }

    /// Puts back the note as it was before LAR's last change, deleted or not.
    pub fn undo_lar(&self, key: &str) -> Result<(), StoreError> {
        let tx = self.db.unchecked_transaction()?;
        let n = tx.execute(
            "INSERT OR REPLACE INTO notes (key, text, title, updated, subject, pinned) SELECT key, text, title, updated, subject, pinned FROM note_undo WHERE key = ?1",
            [key],
        )?;
        if n == 0 {
            return Err(StoreError::NothingToUndo);
        }
        tx.execute("DELETE FROM note_undo WHERE key = ?1", [key])?;
        tx.execute("DELETE FROM chunks WHERE note_key = ?1", [key])?; // search reads the old words again
        tx.commit()?;
        Ok(())
    }

    /// Notes with a change of LAR's that can still be undone.
    pub fn undo_keys(&self) -> Result<Vec<String>, StoreError> {
        let mut q = self.db.prepare("SELECT key FROM note_undo")?;
        let keys = q.query_map([], |r| r.get(0))?.collect::<Result<_, _>>()?;
        Ok(keys)
    }

    /// Deletes a note with its chunks and photos, in one transaction (046 C17). The student's own delete
    /// also drops LAR's Undo for it, so a card left in the chat can't bring the note back.
    pub fn delete_note(&self, key: &str) -> Result<(), StoreError> {
        let tx = self.db.unchecked_transaction()?;
        for table in ["notes WHERE key", "chunks WHERE note_key", "photos WHERE note_key", "note_undo WHERE key"] {
            tx.execute(&format!("DELETE FROM {table} = ?1"), [key])?;
        }
        tx.commit()?;
        Ok(())
    }

    /// Adds a photo. A note with no row gets one, with no text and `title`, in
    /// the same transaction (C17c), and `subject` files a freeform note (the
    /// held one); either way it moves up its subject (C15a). The 21st photo is refused.
    pub fn add_photo(&self, key: &str, photo: &NewPhoto, title: Option<&str>, subject: Option<&str>, now: i64) -> Result<Photo, StoreError> {
        let tx = self.db.unchecked_transaction()?;
        let have: i64 = tx.query_row("SELECT COUNT(*) FROM photos WHERE note_key = ?1", [key], |r| r.get(0))?;
        if have >= MAX_PHOTOS {
            return Err(StoreError::TooManyPhotos);
        }
        tx.execute(
            "INSERT INTO notes (key, text, title, updated) VALUES (?1, '', ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET title = COALESCE(excluded.title, notes.title), updated = excluded.updated",
            params![key, title, now],
        )?;
        if let (true, Some(code)) = (key.starts_with("note:"), subject.map(str::trim).filter(|s| !s.is_empty())) {
            tx.execute("UPDATE notes SET subject = ?2 WHERE key = ?1", params![key, code])?;
        }
        tx.execute("INSERT INTO photos (note_key, w, h, created, bytes) VALUES (?1, ?2, ?3, ?4, ?5)", params![key, photo.w, photo.h, now, photo.bytes])?;
        let id = tx.last_insert_rowid();
        tx.commit()?;
        Ok(Photo { id, w: photo.w, h: photo.h, created: now })
    }

    /// Keeps a small copy for the strip, so it never loads full photos.
    pub fn set_photo_thumb(&self, id: i64, thumb: &[u8]) -> Result<(), StoreError> {
        self.db.execute("UPDATE photos SET thumb = ?2 WHERE id = ?1", params![id, thumb])?;
        Ok(())
    }

    /// The strip's copy, or the photo itself when it has none yet.
    pub fn photo_thumb(&self, id: i64) -> Result<Vec<u8>, StoreError> {
        Ok(self.db.query_row("SELECT COALESCE(thumb, bytes) FROM photos WHERE id = ?1", [id], |r| r.get(0))?)
    }

    /// A note's photos, oldest first. Never reads the bytes.
    pub fn photos(&self, key: &str) -> Result<Vec<Photo>, StoreError> {
        let mut q = self.db.prepare("SELECT id, w, h, created FROM photos WHERE note_key = ?1 ORDER BY id")?;
        let rows = q.query_map([key], |r| Ok(Photo { id: r.get(0)?, w: r.get(1)?, h: r.get(2)?, created: r.get(3)? }))?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub fn photo_bytes(&self, id: i64) -> Result<Vec<u8>, StoreError> {
        Ok(self.db.query_row("SELECT bytes FROM photos WHERE id = ?1", [id], |r| r.get(0))?)
    }

    /// Every photo for a backup file. ponytail: all in memory at once (at most 20 per note);
    /// stream per photo if backups grow past the file cap.
    pub fn backup_photos(&self) -> Result<Vec<crate::backup::BackupPhoto>, StoreError> {
        let mut q = self.db.prepare("SELECT note_key, w, h, created, bytes, thumb FROM photos ORDER BY id")?;
        let rows = q.query_map([], |r| {
            Ok(crate::backup::BackupPhoto {
                note_key: r.get(0)?,
                w: r.get(1)?,
                h: r.get(2)?,
                created: r.get(3)?,
                data: B64.encode(r.get::<_, Vec<u8>>(4)?),
                thumb: r.get::<_, Option<Vec<u8>>>(5)?.map(|t| B64.encode(t)),
            })
        })?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    /// Removes one photo. A note left with no photos and no text goes too, with
    /// its chunks, in the same transaction.
    pub fn delete_photo(&self, id: i64) -> Result<(), StoreError> {
        let tx = self.db.unchecked_transaction()?;
        let key: Option<String> = tx.query_row("SELECT note_key FROM photos WHERE id = ?1", [id], |r| r.get(0)).optional()?;
        tx.execute("DELETE FROM photos WHERE id = ?1", [id])?;
        if let Some(key) = key {
            tx.execute(
                "DELETE FROM notes WHERE key = ?1 AND TRIM(text) = '' AND NOT EXISTS (SELECT 1 FROM photos WHERE note_key = ?1)",
                [&key],
            )?;
            tx.execute("DELETE FROM chunks WHERE note_key = ?1 AND NOT EXISTS (SELECT 1 FROM notes WHERE key = ?1)", [&key])?;
        }
        tx.commit()?;
        Ok(())
    }

    /// The note (if any) and its photos as a `.zip`: `notes.md`, and each
    /// photo under `photos/` named for its note (046 C17). `key` empty: every note.
    pub fn export_zip(&self, key: Option<&str>) -> Result<Vec<u8>, StoreError> {
        use std::io::Write;
        let mut list = self.notes()?;
        if let Some(k) = key {
            list.retain(|n| n.key == k);
        }
        let mut zip = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
        let opts = zip::write::SimpleFileOptions::default();
        let zerr = |e: zip::result::ZipError| StoreError::Io(std::io::Error::other(e));
        zip.start_file("notes.md", opts).map_err(zerr)?;
        zip.write_all(crate::notes::markdown(&list).as_bytes())?;
        for n in &list {
            let name: String = crate::notes::heading(n).chars().map(|c| if c.is_alphanumeric() || c == ' ' || c == '-' { c } else { '_' }).collect();
            for (i, p) in self.photos(&n.key)?.iter().enumerate() {
                zip.start_file(format!("photos/{} {}.jpg", name.trim(), i + 1), opts).map_err(zerr)?;
                zip.write_all(&self.photo_bytes(p.id)?)?;
            }
        }
        Ok(zip.finish().map_err(zerr)?.into_inner())
    }

    /// Pins or unpins a note. Not an edit: `updated` stays, so the note neither
    /// moves in its list nor goes stale for the AI.
    pub fn set_note_pin(&self, key: &str, pinned: bool) -> Result<(), StoreError> {
        match self.db.execute("UPDATE notes SET pinned = ?2 WHERE key = ?1", params![key, pinned])? {
            0 => Err(StoreError::NoSuchNote),
            _ => Ok(()),
        }
    }

    /// Files a freeform note under a subject, or under none. Not an edit, like
    /// a pin. A class note's subject is its key, and a day note has none.
    pub fn set_note_subject(&self, key: &str, subject: Option<&str>) -> Result<(), StoreError> {
        if !key.starts_with("note:") {
            return Err(StoreError::SubjectIsFixed);
        }
        let subject = subject.map(str::trim).filter(|s| !s.is_empty());
        match self.db.execute("UPDATE notes SET subject = ?2 WHERE key = ?1", params![key, subject])? {
            0 => Err(StoreError::NoSuchNote),
            _ => Ok(()),
        }
    }

    /// Replaces a note's chunks with `chunks` (text and unit vector each).
    pub fn replace_chunks(&self, note_key: &str, note_updated: i64, model: &str, chunks: &[(String, Vec<f32>)]) -> Result<(), StoreError> {
        let tx = self.db.unchecked_transaction()?;
        tx.execute("DELETE FROM chunks WHERE note_key = ?1", [note_key])?;
        // A note edited or emptied while it was embedded keeps no chunks of its old words.
        let current = !crate::notes::is_known_key(note_key)
            || tx.query_row("SELECT EXISTS (SELECT 1 FROM notes WHERE key = ?1 AND updated = ?2)", params![note_key, note_updated], |r| r.get::<_, bool>(0))?;
        if current {
            for (n, (text, vec)) in chunks.iter().enumerate() {
                let blob: Vec<u8> = vec.iter().flat_map(|f| f.to_le_bytes()).collect();
                tx.execute(
                    "INSERT INTO chunks (note_key, n, text, vec, note_updated, model) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                    params![note_key, n as i64, text, blob, note_updated, model],
                )?;
            }
        }
        tx.commit()?;
        Ok(())
    }

    /// Every chunk made by `model`: (note key, text, vector).
    pub fn chunks(&self, model: &str) -> Result<Vec<(String, String, Vec<f32>)>, StoreError> {
        let mut q = self.db.prepare("SELECT note_key, text, vec FROM chunks WHERE model = ?1 ORDER BY note_key, n")?;
        let rows = q.query_map([model], |r| {
            let blob: Vec<u8> = r.get(2)?;
            let vec = blob.chunks(4).filter_map(|b| b.try_into().ok().map(f32::from_le_bytes)).collect();
            Ok((r.get(0)?, r.get(1)?, vec))
        })?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    /// Everything searchable right now, notes first. A deck without cards or a
    /// plan without items has nothing to say and is left out.
    pub fn sources(&self) -> Result<Vec<Source>, StoreError> {
        let mut out: Vec<Source> = self
            .notes()?
            .into_iter()
            .filter(|n| !n.text.trim().is_empty())
            .map(|n| Source { title: crate::notes::heading(&n), key: n.key, text: n.text, stamp: n.updated })
            .collect();
        for d in self.decks()? {
            let cards = d.cards.iter().map(|c| format!("{}: {}", c.front.trim(), c.back.trim()));
            let text = std::iter::once(d.name.clone()).chain(cards).collect::<Vec<_>>().join("\n\n");
            if !d.cards.is_empty() {
                out.push(Source { key: format!("card:{}", d.id), title: format!("Cards · {}", d.name), stamp: stamp_of(&text), text });
            }
        }
        for (code, plan) in self.get::<BTreeMap<String, Plan>>("syllabus")?.unwrap_or_default() {
            let items = plan.items.iter().map(|i| {
                let when = match (i.week, i.date) {
                    (Some(w), _) => format!("Week {w} · "),
                    (None, Some(d)) => format!("{d} · "),
                    _ => String::new(),
                };
                format!("{when}{:?}: {}", i.kind, i.topic.trim())
            });
            let grading = plan.grading.iter().map(|c| format!("Grading: {} {}%", c.name.trim(), c.weight));
            let lines: Vec<String> = items.chain(grading).collect();
            if !lines.is_empty() {
                let text = format!("{code} syllabus\n\n{}", lines.join("\n\n"));
                out.push(Source { key: format!("plan:{code}"), title: format!("Syllabus · {code}"), stamp: stamp_of(&text), text });
            }
        }
        Ok(out)
    }

    /// Sources with no chunks from `model` at their current stamp. The AI embeds
    /// these just before a search; nothing here embeds.
    pub fn stale_sources(&self, model: &str) -> Result<Vec<Source>, StoreError> {
        let mut q = self.db.prepare("SELECT DISTINCT note_key, note_updated FROM chunks WHERE model = ?1")?;
        let have: std::collections::HashSet<(String, i64)> =
            q.query_map([model], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<Result<_, _>>()?;
        Ok(self.sources()?.into_iter().filter(|s| !have.contains(&(s.key.clone(), s.stamp))).collect())
    }

    /// Drops chunks whose source is gone (a deleted deck, a cleared plan).
    pub fn prune_chunks(&self) -> Result<(), StoreError> {
        let keys: std::collections::HashSet<String> = self.sources()?.into_iter().map(|s| s.key).collect();
        let mut q = self.db.prepare("SELECT DISTINCT note_key FROM chunks")?;
        let gone: Vec<String> = q.query_map([], |r| r.get(0))?.collect::<Result<Vec<String>, _>>()?.into_iter().filter(|k| !keys.contains(k)).collect();
        for k in gone {
            self.db.execute("DELETE FROM chunks WHERE note_key = ?1", [k])?;
        }
        Ok(())
    }

    pub fn decks(&self) -> Result<Vec<Deck>, StoreError> {
        let mut q = self.db.prepare("SELECT json FROM decks ORDER BY id")?;
        let rows = q.query_map([], |r| r.get::<_, String>(0))?;
        rows.map(|j| Ok(serde_json::from_str(&j?)?)).collect()
    }

    pub fn deck(&self, id: &str) -> Result<Option<Deck>, StoreError> {
        let json: Option<String> = self.db.query_row("SELECT json FROM decks WHERE id = ?1", [id], |r| r.get(0)).optional()?;
        Ok(json.map(|j| serde_json::from_str(&j)).transpose()?)
    }

    pub fn save_deck(&self, deck: &Deck) -> Result<(), StoreError> {
        self.db.execute(
            "INSERT INTO decks (id, json) VALUES (?1, ?2) ON CONFLICT(id) DO UPDATE SET json = excluded.json",
            params![deck.id, serde_json::to_string(deck)?],
        )?;
        Ok(())
    }

    pub fn delete_deck(&self, id: &str) -> Result<(), StoreError> {
        self.db.execute("DELETE FROM decks WHERE id = ?1", [id])?;
        self.db.execute("DELETE FROM chunks WHERE note_key = ?1", [format!("card:{id}")])?;
        let mut bests = self.bests()?;
        if bests.remove(id).is_some() {
            self.put("study_bests", &bests)?;
        }
        Ok(())
    }

    /// Saves one answer: the deck with the card's new memory (none for practice), the answer itself, and
    /// what its day now adds up to. All or nothing (065 C3, 066 C1).
    pub fn answer(&self, deck: Option<&Deck>, mut e: StudyEvent) -> Result<DayTotal, StoreError> {
        let tx = self.db.unchecked_transaction()?;
        e.day = study_log::day_for(e.day, &self.days_after(e.day)?);
        if e.id.is_empty() {
            e.id = tx.query_row("SELECT lower(hex(randomblob(16)))", [], |r| r.get(0))?;
        }
        let day = e.day.to_string();
        let seen = tx.query_row("SELECT EXISTS (SELECT 1 FROM study_events WHERE day = ?1 AND deck = ?2 AND card = ?3)", [&day, &e.deck, &e.card], |r| r.get(0))?;
        if let Some(deck) = deck {
            self.save_deck(deck)?;
        }
        tx.execute(PUT_EVENT, params![e.id, day, e.deck, e.card, serde_json::to_string(&e)?])?;
        let mut total = day_total(&tx, &day)?.unwrap_or_default();
        // Counting what's left reads every deck, so it stops once the day counts.
        let left = if total.studied { Left { due: 0, cards: 0 } } else { Left::of(&self.decks()?, e.at) };
        let habit = self.habit()?;
        total.add(&e, seen, left, habit.goal);
        if !total.won_back && total.cards >= habit.goal {
            total.won_back = study_log::wins_back(&self.study_days()?, &habit, e.day, total.cards);
        }
        tx.execute(PUT_DAY, params![day, serde_json::to_string(&total)?])?;
        // The days answered longest ago go first, whatever their date says: a clock set a year ahead must
        // not empty the log or push out the days studied after it was set right.
        if total.answers == 1 {
            tx.execute("DELETE FROM study_events WHERE day NOT IN (SELECT day FROM study_events GROUP BY day ORDER BY MAX(rowid) DESC LIMIT ?1)", [study_log::KEEP_DAYS])?;
        }
        tx.commit()?;
        Ok(total)
    }

    /// The daily goal and the breaks.
    pub fn habit(&self) -> Result<Habit, StoreError> {
        self.get_or_default("habit")
    }

    pub fn save_habit(&self, h: &Habit) -> Result<(), StoreError> {
        self.put("habit", h)
    }

    /// What is kept under `key`, for a backup: nothing when there is none or it can't be read. A file that says
    /// nothing leaves the phone's alone on restore, and one bad row never stops a backup.
    pub(crate) fn kept<T: DeserializeOwned>(&self, key: &str) -> Option<T> {
        self.get(key).ok().flatten()
    }

    /// The exam runs (067), as saved. `exam_run::current` gives them the date their exam has now.
    pub fn exam_runs(&self) -> Result<Vec<ExamRun>, StoreError> {
        self.get_or_default("exam_runs")
    }

    pub fn save_exam_runs(&self, runs: &[ExamRun]) -> Result<(), StoreError> {
        self.put("exam_runs", &runs)
    }

    /// Today's quests, picked the first time they are asked for that day, with what is done by now. The day is
    /// paid for each one done that it hasn't paid for, so a board picked twice never pays the same work twice
    /// (066 C11, C12).
    pub fn quests(&self, f: &quests::Facts) -> Result<Board, StoreError> {
        let kept = self.get_or_default::<Option<Board>>("quests")?.filter(|b| b.day == f.today);
        let mut board = kept.clone().unwrap_or_else(|| Board::pick(f));
        let done = board.check(f);
        if kept.as_ref() == Some(&board) {
            return Ok(board);
        }
        let tx = self.db.unchecked_transaction()?;
        self.put("quests", &board)?;
        let day = f.today.to_string();
        let mut total = day_total(&tx, &day)?.unwrap_or_default();
        let pays = done.saturating_sub(total.quests);
        if pays > 0 {
            total.quests += pays;
            total.bonus = total.bonus.saturating_add(pays * quests::QUEST_XP);
            tx.execute(PUT_DAY, params![day, serde_json::to_string(&total)?])?;
        }
        tx.commit()?;
        Ok(board)
    }

    /// The student card (069).
    pub fn card(&self) -> Result<Card, StoreError> {
        // Not `get_or_default`: an unreadable card must not be saved over as an empty one, with what it owns.
        Ok(self.get("card")?.unwrap_or_default())
    }

    pub fn save_card(&self, card: &Card) -> Result<(), StoreError> {
        self.put("card", card)
    }

    /// Best scores by deck id, or `all` for the all-due session (055 C14, 066 C23).
    pub fn bests(&self) -> Result<BTreeMap<String, u32>, StoreError> {
        self.get_or_default("study_bests")
    }

    /// Keeps `score` when it beats the deck's best. Returns the best from before.
    pub fn beat(&self, deck: &str, score: u32) -> Result<u32, StoreError> {
        let mut bests = self.bests()?;
        let before = bests.get(deck).copied().unwrap_or(0);
        if score > before {
            bests.insert(deck.to_string(), score);
            self.put("study_bests", &bests)?;
        }
        Ok(before)
    }

    pub fn study_days(&self) -> Result<Days, StoreError> {
        self.read_days("SELECT day, json FROM study_days WHERE day > ?1", "")
    }

    /// The few days a clock set back may have left ahead of `day`.
    fn days_after(&self, day: Date) -> Result<Days, StoreError> {
        self.read_days("SELECT day, json FROM study_days WHERE day > ?1 ORDER BY day LIMIT 8", &day.to_string())
    }

    /// A row that can't be read is left out: one bad day must not stop studying or a backup.
    fn read_days(&self, sql: &str, after: &str) -> Result<Days, StoreError> {
        let mut q = self.db.prepare(sql)?;
        let rows = q.query_map([after], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?.collect::<Result<Vec<_>, _>>()?;
        Ok(rows.into_iter().filter_map(|(day, json)| Some((day.parse().ok()?, serde_json::from_str(&json).ok()?))).collect())
    }

    /// The answers still kept, oldest first. One that can't be read is left out.
    pub fn study_events(&self) -> Result<Vec<StudyEvent>, StoreError> {
        let mut q = self.db.prepare("SELECT json FROM study_events ORDER BY day, rowid")?;
        let rows = q.query_map([], |r| r.get::<_, String>(0))?.collect::<Result<Vec<_>, _>>()?;
        Ok(rows.iter().filter_map(|j| serde_json::from_str(j).ok()).collect())
    }

    /// Sign-out: drops what came from SIS (schedule, grades, the server)
    /// and keeps what the student made: notes, decks and streak, syllabus
    /// pages, goals, class marks and colours.
    /// What the last eMabini sync read. It lives in the student's own store,
    /// next to but apart from the SIS data.
    pub fn mabini(&self) -> Result<crate::mabini::MabiniData, StoreError> {
        Ok(self.get("mabini")?.unwrap_or_default())
    }

    pub fn save_mabini(&self, data: &crate::mabini::MabiniData) -> Result<(), StoreError> {
        self.put("mabini", data)
    }

    pub fn forget_mabini(&self) -> Result<(), StoreError> {
        // A quest can name an eMabini deadline, and one that is gone would count as finished.
        self.db.execute("DELETE FROM kv WHERE key IN ('mabini', 'quests')", [])?;
        Ok(())
    }

    pub fn forget_sis(&self) -> Result<(), StoreError> {
        // The student's own classes are theirs, not the SIS's (spec 061 C1).
        let own: Vec<ClassSession> = self.load()?.sessions.into_iter().filter(|s| s.own).collect();
        self.db.execute("DELETE FROM kv WHERE key IN ('sessions', 'grades', 'history', 'host', 'last_synced')", [])?;
        if !own.is_empty() {
            self.put("sessions", &own)?;
        }
        self.forget();
        // What LAR said may quote those grades and classes.
        self.clear_turns()
    }

    /// Adds one chat message. `role` is "me" or "lar"; `ask` marks a message the
    /// model answered, the only ones it is shown again. Keeps the last 60.
    pub fn add_turn(&self, role: &str, text: &str, at: i64, ask: bool, sources: &[TurnSource]) -> Result<(), StoreError> {
        let sources = if sources.is_empty() { None } else { Some(serde_json::to_string(sources)?) };
        self.db.execute("INSERT INTO turns (role, text, at, ask, sources) VALUES (?1, ?2, ?3, ?4, ?5)", params![role, text, at, ask, sources])?;
        self.db.execute("DELETE FROM turns WHERE id <= (SELECT MAX(id) FROM turns) - 60", [])?;
        Ok(())
    }

    /// Replaces the text of LAR's last turn: an answer that "Keep going" made longer (spec 062 C25).
    pub fn extend_last_turn(&self, text: &str) -> Result<(), StoreError> {
        self.db.execute("UPDATE turns SET text = ?1 WHERE id = (SELECT MAX(id) FROM turns WHERE role = 'lar')", [text])?;
        Ok(())
    }

    /// The last `limit` messages, oldest first.
    pub fn turns(&self, limit: usize) -> Result<Vec<Turn>, StoreError> {
        let mut q = self.db.prepare("SELECT role, text, at, ask, sources FROM turns ORDER BY id DESC LIMIT ?1")?;
        let rows = q.query_map([limit as i64], |r| {
            // A row whose sources can't be read keeps its words and loses its chips.
            let sources = r.get::<_, Option<String>>(4)?.and_then(|j| serde_json::from_str(&j).ok()).unwrap_or_default();
            Ok(Turn { role: r.get(0)?, text: r.get(1)?, at: r.get(2)?, ask: r.get(3)?, sources })
        })?;
        let mut v = rows.collect::<Result<Vec<_>, _>>()?;
        v.reverse();
        Ok(v)
    }

    pub fn clear_turns(&self) -> Result<(), StoreError> {
        self.db.execute("DELETE FROM turns", [])?;
        Ok(())
    }

    /// Replaces what a backup carries with the file's, all or nothing (spec 047 C10).
    /// A hand-edited file gets the same limits as the app: known note keys only,
    /// at most `MAX_PHOTOS` per note, and subject colours the app could have set.
    /// SIS data, eMabini data, logins and chat stay as they are. AI chunks go,
    /// because the notes they came from just changed; search re-reads them.
    pub fn restore(&self, b: &Backup) -> Result<(), StoreError> {
        let tx = self.db.unchecked_transaction()?;
        tx.execute_batch("DELETE FROM notes; DELETE FROM decks; DELETE FROM chunks; DELETE FROM note_undo; DELETE FROM study_events; DELETE FROM study_days;")?;
        // Today's quests go with the day they were paid in.
        tx.execute("DELETE FROM kv WHERE key = 'quests'", [])?;
        let notes: Vec<_> = b.notes.iter().filter(|n| crate::notes::is_known_key(&n.key)).collect();
        for n in &notes {
            tx.execute(
                "INSERT INTO notes (key, text, title, updated, subject, pinned) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![n.key, n.text, n.title, n.updated, n.subject, n.pinned],
            )?;
        }
        // Photos follow the notes they belong to, in the same transaction.
        tx.execute("DELETE FROM photos", [])?;
        let mut per_note: BTreeMap<&str, i64> = BTreeMap::new();
        for p in b.photos.iter().filter(|p| notes.iter().any(|n| n.key == p.note_key)) {
            let count = per_note.entry(p.note_key.as_str()).or_default();
            *count += 1;
            if *count > MAX_PHOTOS {
                continue;
            }
            let bad = |_| StoreError::Io(std::io::Error::other("bad photo"));
            let bytes = B64.decode(&p.data).map_err(bad)?;
            let thumb = p.thumb.as_deref().map(|t| B64.decode(t)).transpose().map_err(bad)?;
            tx.execute(
                "INSERT INTO photos (note_key, w, h, created, bytes, thumb) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![p.note_key, p.w, p.h, p.created, bytes, thumb],
            )?;
        }
        for d in &b.decks {
            tx.execute("INSERT INTO decks (id, json) VALUES (?1, ?2)", params![d.id, serde_json::to_string(d)?])?;
        }
        // A file from before the study log has only the old stats.
        let old = study_log::from_stats(&b.study_stats);
        put_days(&tx, if b.study_days.is_empty() { &old } else { &b.study_days })?;
        for e in &b.study_events {
            tx.execute(PUT_EVENT, params![e.id, e.day.to_string(), e.deck, e.card, serde_json::to_string(e)?])?;
        }
        // eMabini's Done marks (`mab:`) belong to this phone's sync; only own ones come from the file.
        let mut done: std::collections::BTreeSet<String> = tx
            .query_row("SELECT json FROM kv WHERE key = 'done'", [], |r| r.get::<_, String>(0))
            .optional()?
            .map(|j| serde_json::from_str(&j))
            .transpose()?
            .unwrap_or_default();
        done.retain(|id| !id.starts_with("own:"));
        done.extend(b.done.iter().filter(|id| id.starts_with("own:")).cloned());
        // Links are checked again here: a hand-edited file must not smuggle one in.
        let class_info = b
            .class_info
            .as_ref()
            .map(|m| {
                m.iter()
                    .map(|(k, i)| ClassInfo::clean(i.link.clone(), i.about.clone()).map(|i| (k.clone(), i)).map_err(|e| StoreError::Io(std::io::Error::other(e))))
                    .filter(|r| r.as_ref().map_or(true, |(_, i)| !i.is_empty()))
                    .collect::<Result<BTreeMap<_, _>, _>>()
            })
            .transpose()?;
        // Own classes replace the phone's own ones; synced ones stay (061 C6).
        let mut sessions: Vec<ClassSession> = tx
            .query_row("SELECT json FROM kv WHERE key = 'sessions'", [], |r| r.get::<_, String>(0))
            .optional()?
            .map(|j| serde_json::from_str(&j))
            .transpose()?
            .unwrap_or_default();
        sessions.retain(|s| !s.own);
        sessions.extend(b.own_classes.iter().cloned().map(|s| ClassSession { own: true, ..s }));
        let mut kv: Vec<(&str, String)> = vec![
            ("sessions", serde_json::to_string(&sessions)?),
            ("marks", serde_json::to_string(&b.marks)?),
            ("colors", serde_json::to_string(&b.colors.iter().filter(|(_, c)| is_color(c)).collect::<BTreeMap<_, _>>())?),
            ("goals", serde_json::to_string(&b.goals)?),
            ("syllabus", serde_json::to_string(&b.syllabus)?),
            ("own_deadlines", serde_json::to_string(&b.own_deadlines)?),
            ("done", serde_json::to_string(&done)?),
        ];
        if let Some(c) = class_info {
            kv.push(("class_info", serde_json::to_string(&c)?));
        }
        // A file from before these existed says nothing about them, so the phone's stay.
        if let Some(h) = &b.habit {
            kv.push(("habit", serde_json::to_string(h)?));
        }
        if let Some(best) = &b.study_bests {
            kv.push(("study_bests", serde_json::to_string(best)?));
        }
        if let Some(runs) = &b.exam_runs {
            kv.push(("exam_runs", serde_json::to_string(runs)?));
        }
        if let Some(card) = &b.card {
            kv.push(("card", serde_json::to_string(card)?));
        }
        for (k, json) in kv {
            tx.execute(UPSERT, params![k, json])?;
        }
        tx.commit()?;
        self.forget();
        Ok(())
    }

    /// Bytes the student's own things take, for Backup and data (C11).
    pub fn space(&self) -> Result<Space, StoreError> {
        let sum = |sql: &str| -> Result<u64, StoreError> { Ok(self.db.query_row(sql, [], |r| r.get::<_, i64>(0))?.max(0) as u64) };
        let notes = sum("SELECT COALESCE(SUM(length(CAST(text AS BLOB)) + length(CAST(COALESCE(title, '') AS BLOB))), 0) FROM notes")?;
        let decks = sum("SELECT COALESCE(SUM(length(CAST(json AS BLOB))), 0) FROM decks")?;
        let other = sum("SELECT COALESCE(SUM(length(CAST(json AS BLOB))), 0) FROM kv")?
            + sum("SELECT COALESCE(SUM(length(CAST(text AS BLOB)) + length(vec)), 0) FROM chunks")?
            + sum("SELECT COALESCE(SUM(length(CAST(text AS BLOB))), 0) FROM turns")?
            + sum("SELECT COALESCE(SUM(length(CAST(json AS BLOB))), 0) FROM study_events")?
            + sum("SELECT COALESCE(SUM(length(CAST(json AS BLOB))), 0) FROM study_days")?;
        let photos = sum("SELECT COALESCE(SUM(length(bytes) + COALESCE(length(thumb), 0)), 0) FROM photos")?;
        Ok(Space { notes, photos, decks, other })
    }

    /// Erase everything on the device, the student's own work included.
    pub fn wipe(&self) -> Result<(), StoreError> {
        let tx = self.db.unchecked_transaction()?;
        tx.execute_batch("DELETE FROM kv; DELETE FROM notes; DELETE FROM decks; DELETE FROM chunks; DELETE FROM turns; DELETE FROM photos; DELETE FROM note_undo; DELETE FROM study_events; DELETE FROM study_days;")?;
        tx.commit()?;
        self.forget();
        // Deleting doesn't shrink the file; erasing everything does (046 Data).
        self.db.execute_batch("VACUUM")?;
        Ok(())
    }
}

#[cfg(feature = "store")]
#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::Weekday;
    use crate::today::{Date, Mark, Marks, Slot};
    use crate::study_log::answered;

    fn dec(d: u8) -> Date {
        Date::new(2026, 12, d)
    }

    #[test]
    fn c23_an_update_moves_the_old_streak_once() {
        let store = Store::in_memory().unwrap();
        store.put("study_stats", &Stats { streak: 60, last_day: Some(dec(4)), reviews_today: 2, ..Default::default() }).unwrap();
        store.move_old_stats().unwrap();
        assert_eq!(study_log::streak(&store.study_days().unwrap(), &Habit::default(), dec(5)).days, 60);
        store.answer(None, answered("1", dec(5))).unwrap();
        store.move_old_stats().unwrap();
        assert_eq!(study_log::streak(&store.study_days().unwrap(), &Habit::default(), dec(5)).days, 61, "opening again changes nothing");
        store.db.execute(UPSERT, params!["study_stats", "not json"]).unwrap();
        store.move_old_stats().expect("an unreadable row doesn't stop the store from opening");
    }

    #[test]
    fn c11_a_quest_pays_once_and_no_day_pays_more_than_three() {
        let store = Store::in_memory().unwrap();
        let bonus = |d| store.study_days().unwrap().get(&dec(d)).map_or(0, |t| t.bonus);
        let morning = quests::tests::facts(dec(1));
        let board = store.quests(&morning).unwrap();
        assert_eq!((board.done, bonus(1)), ([false; 3], 0));
        let five = quests::Facts { cards: 5, ..morning.clone() };
        for _ in 0..3 {
            assert_eq!((store.quests(&five).unwrap().done, bonus(1)), ([true, false, false], 10));
        }
        assert_eq!(store.quests(&morning).unwrap().done, [true, false, false], "done stays done");
        let studied = |day| quests::Facts { cards: 5, total: DayTotal { studied: true, ..Default::default() }, ..quests::tests::facts(day) };
        // A clock moved on and back picks the day's board again.
        for d in [2, 1, 2, 1, 2, 1] {
            store.quests(&quests::tests::facts(dec(d))).unwrap();
            store.quests(&studied(dec(d))).unwrap();
            store.quests(&quests::Facts { cards: 10, ..studied(dec(d)) }).unwrap();
        }
        assert_eq!((bonus(1), bonus(2)), (20, 20), "five cards and a study day, on each");
        assert_eq!(study_log::streak(&store.study_days().unwrap(), &Habit::default(), dec(2)).days, 0, "a quest alone isn't a study day");
    }

    #[test]
    fn c11_restoring_or_leaving_emabini_never_pays_a_quest_twice_or_for_nothing() {
        let bonus = |s: &Store| s.study_days().unwrap().get(&dec(1)).map_or(0, |t| t.bonus);
        let file = |s: &Store| Backup::make(s, "2024-00001-MN-0", [7; 16], vec![], 0).unwrap();
        let morning = quests::tests::facts(dec(1));
        let five = quests::Facts { cards: 5, ..morning.clone() };
        let store = Store::in_memory().unwrap();
        store.quests(&morning).unwrap();
        let before = file(&store);
        store.quests(&five).unwrap();
        let phone = Store::in_memory().unwrap();
        phone.restore(&file(&store)).unwrap();
        // The new phone picks its own three; the one paid on the old phone isn't paid again.
        let studied = quests::Facts { total: DayTotal { studied: true, cards: 5, ..Default::default() }, ..five.clone() };
        phone.quests(&five).unwrap();
        assert_eq!(bonus(&phone), 10);
        phone.quests(&studied).unwrap();
        assert!(bonus(&phone) <= 20, "{}", bonus(&phone));
        store.restore(&before).unwrap();
        assert_eq!(bonus(&store), 0);
        store.quests(&morning).unwrap();
        store.quests(&five).unwrap();
        assert_eq!(bonus(&store), 10, "done again after going back to the morning");
        store.forget_mabini().unwrap();
        assert!(store.get_or_default::<Option<Board>>("quests").unwrap().is_none(), "no eMabini title is left behind");
    }

    #[test]
    fn c1_c2_answers_are_kept_and_make_a_study_day() {
        let store = Store::in_memory().unwrap();
        let mut deck = Deck { id: "d".into(), name: "D".into(), subject: None, cards: (0..8).map(|i| card(&i.to_string())).collect() };
        store.save_deck(&deck).unwrap();
        for c in ["0", "1", "1", "2", "3"] {
            assert!(!store.answer(None, answered(c, dec(1))).unwrap().studied);
        }
        let day = store.answer(None, answered("4", dec(1))).unwrap();
        assert_eq!((day.studied, day.answers, day.cards, day.xp), (true, 6, 5, 10), "the card answered twice pays once");
        let events = store.study_events().unwrap();
        assert_eq!(events.iter().map(|e| e.card.as_str()).collect::<Vec<_>>(), ["0", "1", "1", "2", "3", "4"]);
        assert!(events.iter().all(|e| e.id.len() == 32));
        // 065 C3: the deck and the answer go in together.
        deck.name = "Renamed".into();
        store.answer(Some(&deck), answered("5", dec(1))).unwrap();
        assert_eq!((store.deck("d").unwrap().unwrap().name.as_str(), store.study_events().unwrap().len()), ("Renamed", 7));
    }

    #[test]
    fn c7_a_streak_is_won_back_as_the_cards_come_in() {
        let store = Store::in_memory().unwrap();
        for n in 1..=3 {
            store.answer(None, answered("1", dec(n))).unwrap();
        }
        let streak = || study_log::streak(&store.study_days().unwrap(), &store.habit().unwrap(), dec(6)).days;
        assert_eq!(streak(), 0);
        for c in 1..=19 {
            store.answer(None, answered(&c.to_string(), dec(6))).unwrap();
        }
        assert_eq!(streak(), 1);
        assert!(store.answer(None, answered("20", dec(6))).unwrap().won_back);
        assert_eq!(streak(), 4);
        assert!(store.answer(None, answered("21", dec(6))).unwrap().won_back, "and it stays");
    }

    #[test]
    fn c1_a_date_far_ahead_deletes_no_answers() {
        let store = Store::in_memory().unwrap();
        for n in 1..=9 {
            store.answer(None, answered(&n.to_string(), dec(n))).unwrap();
        }
        store.answer(None, answered("1", Date::new(2027, 12, 9))).unwrap();
        assert_eq!(store.study_events().unwrap().len(), 10);
        let xp = store.study_days().unwrap()[&dec(9)].xp;
        store.answer(None, answered("9", dec(9))).unwrap();
        assert_eq!(store.study_days().unwrap()[&dec(9)].xp, xp, "the same card still pays once that day");
    }

    #[test]
    fn c1_answers_are_kept_for_ninety_study_dates() {
        let store = Store::in_memory().unwrap();
        for n in 0..95 {
            store.answer(None, answered("1", dec(1).add_days(n))).unwrap();
        }
        let events = store.study_events().unwrap();
        assert_eq!((events.len(), events[0].day, store.study_days().unwrap().len()), (90, dec(6), 95), "the days' totals stay");
    }

    #[test]
    fn c23_one_bad_row_blocks_nothing() {
        let store = Store::in_memory().unwrap();
        store.answer(None, answered("1", dec(1))).unwrap();
        store.beat("d", 90).unwrap();
        store.db.execute_batch("INSERT INTO study_days VALUES ('-001-12-03', '{}'), ('2026-12-02', 'oops'); INSERT INTO study_events VALUES ('x', '2026-12-02', 'd', 'z', 'oops');").unwrap();
        for key in ["habit", "study_bests", "exam_runs", "card"] {
            store.db.execute(UPSERT, params![key, "oops"]).unwrap();
        }
        for c in 1..=12 {
            store.answer(None, answered(&c.to_string(), dec(2))).unwrap();
        }
        assert_eq!((store.study_days().unwrap().len(), store.habit().unwrap(), store.bests().unwrap().len()), (2, Habit::default(), 0));
        assert_eq!(store.study_days().unwrap()[&dec(2)].cards, 12);
        assert!(store.exam_runs().unwrap().is_empty() && store.card().is_err(), "an unreadable card says so, rather than look like one that owns nothing");
        let b = Backup::make(&store, "2024-00001-MN-0", [7; 16], vec![], 0).unwrap();
        assert_eq!((b.exam_runs, b.card), (None, None));
    }

    #[test]
    fn c23_going_back_a_version_and_forward_loses_no_day() {
        let store = Store::in_memory().unwrap();
        for c in 1..=12 {
            store.answer(None, answered(&c.to_string(), dec(4))).unwrap();
        }
        store.put("study_stats", &Stats { streak: 2, last_day: Some(dec(4)), reviews_today: 1, ..Default::default() }).unwrap();
        store.move_old_stats().unwrap();
        let days = store.study_days().unwrap();
        assert_eq!((days[&dec(4)].answers, days[&dec(3)].studied), (12, true));
    }

    #[test]
    fn c23_a_day_finished_on_the_older_version_counts() {
        let store = Store::in_memory().unwrap();
        for n in 1..=2 {
            for c in 1..=5 {
                store.answer(None, answered(&c.to_string(), dec(n))).unwrap();
            }
        }
        // Three cards here on the 3rd, then the older version finishes that day and the next.
        store.save_deck(&Deck { id: "d".into(), name: "D".into(), subject: None, cards: (0..8).map(|i| card(&i.to_string())).collect() }).unwrap();
        for c in 1..=3 {
            assert!(!store.answer(None, answered(&c.to_string(), dec(3))).unwrap().studied);
        }
        let here = store.study_days().unwrap()[&dec(3)].clone();
        store.put("study_stats", &Stats { streak: 4, last_day: Some(dec(4)), reviews_today: 6, days: vec![(dec(3), 7), (dec(4), 6)], ..Default::default() }).unwrap();
        store.move_old_stats().unwrap();
        let days = store.study_days().unwrap();
        assert_eq!((days[&dec(3)].studied, days[&dec(3)].answers, days[&dec(3)].xp), (true, 7, here.xp), "the day counts, and keeps the XP it earned here");
        assert_eq!(days[&dec(3)].old, 7, "and its older reviews still pay Fame");
        let s = study_log::streak(&days, &Habit::default(), dec(4));
        assert_eq!((s.days, s.rested), (4, vec![]), "and no rest day is spent on it");
    }

    #[test]
    fn c1_pruning_never_drops_the_answer_just_given() {
        let store = Store::in_memory().unwrap();
        // A clock that was a year ahead for ninety days, then set right.
        for n in 0..90 {
            store.answer(None, answered("1", Date::new(2027, 12, 1).add_days(n))).unwrap();
        }
        let first = store.answer(None, answered("1", dec(9))).unwrap();
        let again = store.answer(None, answered("1", dec(9))).unwrap();
        assert_eq!((first.cards, again.cards, again.xp), (1, 1, first.xp), "the same card counts once that day");
        // And the days after it stay too: the ones answered longest ago go first, whatever their date says.
        for n in 10..=20 {
            store.answer(None, answered("1", dec(n))).unwrap();
        }
        assert_eq!(store.study_events().unwrap().iter().filter(|e| e.day < Date::new(2027, 1, 1)).count(), 13);
    }

    #[test]
    fn c23_bests_are_kept_with_the_decks() {
        let store = Store::in_memory().unwrap();
        store.save_deck(&Deck { id: "d".into(), name: "D".into(), subject: None, cards: vec![] }).unwrap();
        assert_eq!([store.beat("d", 90).unwrap(), store.beat("d", 60).unwrap(), store.beat("d", 120).unwrap()], [0, 90, 90]);
        store.beat("all", 5).unwrap();
        store.forget_sis().unwrap();
        assert_eq!(store.bests().unwrap(), BTreeMap::from([("all".into(), 5), ("d".into(), 120)]), "signing out keeps them");
        store.delete_deck("d").unwrap();
        assert_eq!(store.bests().unwrap(), BTreeMap::from([("all".into(), 5)]));
    }

    #[test]
    fn c3_a_failed_answer_saves_nothing() {
        let store = Store::in_memory().unwrap();
        let deck = Deck { id: "d".into(), name: "D".into(), subject: None, cards: vec![card("1")] };
        store.db.execute_batch("DROP TABLE study_days; CREATE TABLE study_days (day TEXT PRIMARY KEY, json TEXT NOT NULL CHECK (json = ''));").unwrap();
        assert!(store.answer(Some(&deck), answered("1", dec(1))).is_err());
        assert!(store.deck("d").unwrap().is_none() && store.study_events().unwrap().is_empty());
    }

    #[test]
    fn c4_a_clock_a_day_back_counts_for_the_last_day() {
        let store = Store::in_memory().unwrap();
        store.answer(None, answered("1", dec(10))).unwrap();
        store.answer(None, answered("2", dec(9))).unwrap();
        assert_eq!(store.study_days().unwrap().into_iter().map(|(d, t)| (d, t.answers)).collect::<Vec<_>>(), [(dec(10), 2)]);
        store.wipe().unwrap();
        assert!(store.study_days().unwrap().is_empty() && store.study_events().unwrap().is_empty());
    }

    fn card(id: &str) -> crate::study::Card {
        crate::study::Card { id: id.into(), front: id.into(), back: id.into(), accepted: vec![], wrong: vec![], memory: crate::study::Memory::new(0) }
    }

    /// A student a few terms in: a week of classes, eight past terms, colours and own deadlines.
    fn seasoned() -> Snapshot {
        let term = |n: usize| GradeReport {
            subjects: vec![],
            summary: (0..30).map(|i| (format!("Row {i} of term {n}"), "Regular, good standing, 1.75".to_string())).collect(),
            school_year: Some(format!("20{}-20{}", 20 + n, 21 + n)),
            semester: Some("First".into()),
        };
        Snapshot {
            sessions: (0..14u16)
                .map(|i| ClassSession { own: false, room: String::new(),
                    subject_code: format!("COMP 2008{}", i % 7),
                    description: "Data Structures and Algorithms".into(),
                    faculty: "Dela Cruz, Juan".into(),
                    day: Weekday::Monday,
                    start: 450 + i * 90,
                    end: 540 + i * 90,
                    occurrence: 0,
                })
                .collect(),
            grades: Some(term(9)),
            history: (0..8).map(term).collect(),
            colors: (0..7).map(|i| (format!("COMP 2008{i}"), "#e0697e".to_string())).collect(),
            host: Some("sis8.pup.edu.ph".into()),
            last_synced: Some("1794600000".into()),
            ..Snapshot::default()
        }
    }

    #[test]
    fn c2_a_reply_keeps_its_sources_and_an_old_chat_opens_without_them() {
        let path = std::env::temp_dir().join(format!("intportal-turns-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        // A chat saved before chips were kept: the turns table has no sources column.
        Connection::open(&path)
            .unwrap()
            .execute_batch(
                "CREATE TABLE turns (id INTEGER PRIMARY KEY AUTOINCREMENT, role TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, ask INTEGER NOT NULL);
                 INSERT INTO turns (role, text, at, ask) VALUES ('lar', 'An old answer', 1, 1);",
            )
            .unwrap();
        let store = Store::open_plain(&path).unwrap();
        let from = vec![TurnSource { key: "note:trees".into(), title: "Trees".into() }];
        store.add_turn("me", "What is a heap?", 2, true, &[]).unwrap();
        store.add_turn("lar", "A heap is a tree.", 2, true, &from).unwrap();
        let turns = store.turns(40).unwrap();
        let _ = std::fs::remove_file(&path);
        assert_eq!(turns.iter().map(|t| t.sources.clone()).collect::<Vec<_>>(), [vec![], vec![], from]);
        assert_eq!(turns[0].text, "An old answer");
    }

    #[test]
    fn save_writes_only_the_keys_that_changed() {
        let store = Store::in_memory().unwrap();
        let mut snap = seasoned();
        store.save(&snap).unwrap();
        let before = store.db.total_changes();
        snap.done.insert("own:1".into());
        store.save(&snap).unwrap();
        assert_eq!(store.db.total_changes() - before, 1, "ticking one deadline writes one row, not the whole student");
        assert_eq!(store.load().unwrap(), snap);
    }

    #[test]
    fn what_is_saved_is_on_disk_not_only_in_memory() {
        let path = std::env::temp_dir().join(format!("intportal-store-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let mut snap = seasoned();
        {
            let store = Store::open_plain(&path).unwrap();
            store.save(&snap).unwrap();
            snap.colors.insert("COMP 20083".into(), "#5fbf9c".into());
            store.save(&snap).unwrap();
        }
        let reopened = Store::open_plain(&path).unwrap().load().unwrap();
        let _ = std::fs::remove_file(&path);
        assert_eq!(reopened, snap);
    }

    #[test]
    fn signing_out_of_the_sis_keeps_own_classes_and_a_backup_carries_them() {
        let store = Store::in_memory().unwrap();
        let mut snap = seasoned();
        let own = crate::own_class::OwnClass { name: "Org meeting".into(), meetings: vec![crate::own_class::Meeting { days: vec![crate::model::Weekday::Friday], start: 1020, end: 1080 }], ..Default::default() };
        crate::own_class::save(&mut snap, None, own).unwrap();
        snap.school = Some("Bulacan State".into());
        store.save(&snap).unwrap();
        let synced = snap.sessions.iter().filter(|s| !s.own).count();
        assert!(synced > 0);
        store.forget_sis().unwrap();
        let kept = store.load().unwrap();
        assert_eq!(kept.sessions.iter().map(|s| (s.own, s.subject_code.as_str())).collect::<Vec<_>>(), [(true, "OM")]);
        assert_eq!(kept.school.as_deref(), Some("Bulacan State"));

        let b = Backup::make(&store, "OWN-SCHEDULE", [0; 16], vec![], 1).unwrap();
        assert_eq!(b.own_classes.len(), 1);
        let fresh = Store::in_memory().unwrap();
        fresh.save(&seasoned()).unwrap();
        fresh.restore(&b).unwrap();
        let back = fresh.load().unwrap().sessions;
        assert_eq!((back.iter().filter(|s| s.own).count(), back.iter().filter(|s| !s.own).count()), (1, synced), "own classes come back, synced ones stay");
    }

    #[test]
    fn load_is_never_stale_after_sign_out_restore_or_wipe() {
        let store = Store::in_memory().unwrap();
        let snap = seasoned();
        store.save(&snap).unwrap();
        assert_eq!(store.load().unwrap(), snap);

        store.forget_sis().unwrap();
        let out = store.load().unwrap();
        assert!(out.sessions.is_empty() && out.grades.is_none() && out.host.is_none(), "signing out drops the SIS data");
        assert_eq!(out.colors, snap.colors, "and keeps the student's own");

        let mut file = Backup::make(&store, "2024-00001-MN-0", [7; 16], vec![], 0).unwrap();
        file.colors = BTreeMap::from([("COMP 20083".to_string(), "#7ea3e0".to_string())]);
        store.restore(&file).unwrap();
        assert_eq!(store.load().unwrap().colors, file.colors, "a restore shows at once");

        store.wipe().unwrap();
        assert_eq!(store.load().unwrap(), Snapshot::default());
    }

    /// Run with `cargo test -p intportal-core --release bench_ -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn bench_load_and_one_edit() {
        let store = Store::in_memory().unwrap();
        let mut snap = seasoned();
        store.save(&snap).unwrap();
        let t = std::time::Instant::now();
        for _ in 0..2000 {
            std::hint::black_box(store.load().unwrap());
        }
        let load = t.elapsed().as_secs_f64() * 1e6 / 2000.0;
        let t = std::time::Instant::now();
        for i in 0..500 {
            snap = store.load().unwrap();
            snap.done.insert(format!("own:{i}"));
            store.save(&snap).unwrap();
        }
        let edit = t.elapsed().as_secs_f64() * 1e6 / 500.0;
        println!("load: {load:.1} us   one edit (load, change, save): {edit:.1} us");
    }

    #[test]
    fn mabini_data_is_kept_apart_from_the_sis_data() {
        let store = Store::in_memory().unwrap();
        assert_eq!(store.mabini().unwrap(), crate::mabini::MabiniData::default());
        let data = crate::mabini::MabiniData { last_synced: Some(5), ..Default::default() };
        store.save_mabini(&data).unwrap();
        assert_eq!(store.mabini().unwrap(), data);
        store.forget_sis().unwrap();
        assert_eq!(store.mabini().unwrap(), data, "signing out of the SIS leaves eMabini alone");
        store.forget_mabini().unwrap();
        assert_eq!(store.mabini().unwrap(), crate::mabini::MabiniData::default());
    }

    #[test]
    fn c1_class_info_survives_sync() {
        let store = Store::in_memory().unwrap();
        let mut snap = Snapshot::default();
        snap.class_info.insert("COMP 20073".into(), ClassInfo { link: Some("https://meet.google.com/x".into()), about: Some("Room B".into()) });
        store.save(&snap).unwrap();
        // A sync rewrites sessions and grades on the loaded snapshot.
        let mut synced = store.load().unwrap();
        synced.sessions.clear();
        synced.last_synced = Some("2".into());
        store.save(&synced).unwrap();
        assert_eq!(store.load().unwrap().class_info, snap.class_info);
        // Sign-out forgets SIS data only; Erase everything removes it.
        store.forget_sis().unwrap();
        assert_eq!(store.load().unwrap().class_info, snap.class_info);
        store.wipe().unwrap();
        assert!(store.load().unwrap().class_info.is_empty());
    }

    #[test]
    fn round_trips_and_wipes() {
        let store = Store::in_memory().unwrap();
        assert_eq!(store.load().unwrap(), Snapshot::default());

        let session = ClassSession { own: false, room: String::new(),
            subject_code: "COMP 20073".into(),
            description: "Data Structures".into(),
            faculty: "SANTOS, JUAN".into(),
            day: Weekday::Tuesday,
            start: 840,
            end: 960,
            occurrence: 0,
        };
        let mut snap = Snapshot { sessions: vec![session.clone()], host: Some("sis8.pup.edu.ph".into()), ..Default::default() };
        snap.marks.mode.set(&session.id(), Some(Date::new(2026, 8, 3)), Some(Mark::Vacant));
        snap.marks.moved.set(&session.id(), None, Some(Slot { day: Weekday::Friday, start: 600, end: 720 }));
        snap.colors.insert("COMP 20073".into(), "#3b82f6".into());
        snap.goals = Goals { target_gpa: Some(1.5), program_units: Some(152.0) };
        store.save(&snap).unwrap();
        assert_eq!(store.load().unwrap(), snap);

        store.wipe().unwrap();
        assert_eq!(store.load().unwrap(), Snapshot::default());
    }

    #[test]
    fn sign_out_forgets_sis_data_but_keeps_the_students_work() {
        let store = Store::in_memory().unwrap();
        let mut snap = Snapshot { host: Some("sis8.pup.edu.ph".into()), last_synced: Some("1".into()), ..Default::default() };
        snap.sessions.push(ClassSession { own: false, room: String::new(), subject_code: "A".into(), description: String::new(), faculty: String::new(), day: Weekday::Monday, start: 0, end: 60, occurrence: 0 });
        snap.grades = Some(GradeReport { subjects: vec![], summary: BTreeMap::new(), school_year: None, semester: None });
        snap.colors.insert("A".into(), "var(--s2)".into());
        snap.goals.target_gpa = Some(1.5);
        snap.marks.mode.set("A-1-0-60", None, Some(Mark::Online));
        snap.syllabus.insert("A".into(), Plan { target: Some(90.0), ..Default::default() });
        store.save(&snap).unwrap();
        store.set_note("class:A", "keep me", None, 1).unwrap();
        store.save_deck(&Deck { id: "d".into(), name: "D".into(), subject: None, cards: vec![] }).unwrap();
        store.answer(None, answered("1", Date::new(2026, 12, 1))).unwrap();

        store.forget_sis().unwrap();
        let kept = store.load().unwrap();
        assert_eq!((kept.sessions.len(), kept.grades, kept.host, kept.last_synced), (0, None, None, None));
        assert_eq!((kept.colors, kept.goals, kept.marks, kept.syllabus), (snap.colors, snap.goals, snap.marks, snap.syllabus));
        assert_eq!((store.notes().unwrap().len(), store.decks().unwrap().len(), store.study_days().unwrap().len(), store.study_events().unwrap().len()), (1, 1, 1, 1));
    }

    #[test]
    fn each_student_number_gets_its_own_file() {
        assert_eq!(account_file("2023-00123-MN-0"), account_file(" 2023-00123-mn-0 "));
        assert_ne!(account_file("2023-00123-MN-0"), account_file("2023-00124-MN-0"));
        let f = account_file("2023-00123-MN-0");
        assert!(f.starts_with("account-") && f.ends_with(".sqlite") && !f.contains("2023"));
    }

    #[test]
    fn marks_saved_before_moves_existed_still_load() {
        let old = r#"{"term":{"A-1-0-60":"online"},"weekly":{"A-1-0-60":{"2026-08-03":"vacant"}}}"#;
        let marks: Marks = serde_json::from_str(old).unwrap();
        assert_eq!(marks.mode.get("A-1-0-60", Date::new(2026, 8, 5)), Some(Mark::Vacant));
        assert_eq!(marks.mode.get("A-1-0-60", Date::new(2026, 8, 10)), Some(Mark::Online));
        assert_eq!(marks.moved, Default::default());
    }

    #[test]
    fn c8_delete_note_drops_chunks() {
        let store = Store::in_memory().unwrap();
        store.set_note("note:a", "Trees are graphs", None, 100).unwrap();
        store.replace_chunks("note:a", 100, "m", &[("Trees are graphs".into(), vec![1.0, 0.0])]).unwrap();
        assert_eq!(store.chunks("m").unwrap().len(), 1);
        store.set_note("note:a", "", None, 200).unwrap();
        assert!(store.notes().unwrap().is_empty());
        assert!(store.chunks("m").unwrap().is_empty(), "spec 040 C8: the AI can't quote a deleted note");
    }

    const OLD_NOTES: &str = "CREATE TABLE notes (key TEXT PRIMARY KEY, text TEXT NOT NULL, title TEXT, updated INTEGER NOT NULL);";

    fn temp_store(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("intportal-store-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir.join("store.db")
    }

    #[test]
    fn old_schema_opens_and_gains_columns() {
        let path = temp_store("old");
        let db = Connection::open(&path).unwrap();
        db.execute_batch(OLD_NOTES).unwrap();
        db.execute("INSERT INTO notes (key, text, title, updated) VALUES ('note:a', 'Trees', 'Ideas', 100)", []).unwrap();
        drop(db);

        let store = Store::open_plain(&path).unwrap();
        let notes = store.notes().unwrap();
        assert_eq!((notes[0].text.as_str(), notes[0].updated, notes[0].subject.as_deref(), notes[0].pinned), ("Trees", 100, None, false));
        store.set_note_pin("note:a", true).unwrap();
        drop(store);

        let store = Store::open_plain(&path).unwrap();
        assert!(store.notes().unwrap()[0].pinned, "a second open changes nothing");
        drop(store);

        // A crash between the two ALTERs leaves one column: the next open adds the other.
        let path = temp_store("half");
        let db = Connection::open(&path).unwrap();
        db.execute_batch(OLD_NOTES).unwrap();
        db.execute_batch("ALTER TABLE notes ADD COLUMN subject TEXT;").unwrap();
        drop(db);
        let store = Store::open_plain(&path).unwrap();
        assert!(store.notes().unwrap().is_empty());
    }

    #[test]
    fn migration_error_is_not_locked() {
        // A view named `notes` can't take a new column, so the migration fails.
        for (name, encrypted) in [("plain", false), ("encrypted", true)] {
            let path = temp_store(&format!("broken-{name}"));
            let db = Connection::open(&path).unwrap();
            db.execute_batch("CREATE VIEW notes AS SELECT 1 AS key;").unwrap();
            drop(db);
            let result = if encrypted { Store::open(&path, &[7; 32]) } else { Store::open_plain(&path) };
            let error = result.err().expect("the migration fails");
            assert!(!matches!(error, StoreError::Locked), "{name}: the shell would move the store aside");
            assert!(path.exists(), "{name}: the store stays where it is");
        }
    }

    #[test]
    fn pin_and_subject_keep_updated() {
        let store = Store::in_memory().unwrap();
        store.set_note("note:a", "alpha", None, 100).unwrap();
        store.set_note("note:b", "beta", None, 200).unwrap();
        store.replace_chunks("note:a", 100, "m", &[("alpha".into(), vec![1.0])]).unwrap();

        store.set_note_pin("note:a", true).unwrap();
        store.set_note_subject("note:a", Some("MATH 1")).unwrap();
        let notes = store.notes().unwrap();
        assert_eq!(notes.iter().map(|n| n.key.as_str()).collect::<Vec<_>>(), ["note:b", "note:a"], "no jump in the list");
        assert_eq!((notes[1].updated, notes[1].pinned, notes[1].subject.as_deref()), (100, true, Some("MATH 1")));
        assert_eq!(store.stale_sources("m").unwrap().iter().map(|s| s.key.as_str()).collect::<Vec<_>>(), ["note:b"], "still fresh for the AI");

        store.set_note_subject("note:a", Some("  ")).unwrap();
        assert_eq!(store.notes().unwrap()[1].subject, None, "blank means General");
        store.set_note_subject("note:a", Some("MATH 1")).unwrap();
        store.set_note_subject("note:a", None).unwrap();
        assert_eq!(store.notes().unwrap()[1].subject, None);
        store.set_note_pin("note:a", false).unwrap();
        assert!(!store.notes().unwrap()[1].pinned);
    }

    #[test]
    fn autosave_does_not_touch_pin_or_subject() {
        let store = Store::in_memory().unwrap();
        store.set_note("note:a", "alpha", Some("Name"), 100).unwrap();
        store.set_note_pin("note:a", true).unwrap();
        store.set_note_subject("note:a", Some("MATH 1")).unwrap();
        store.set_note("note:a", "alpha beta", None, 200).unwrap();
        let note = &store.notes().unwrap()[0];
        assert_eq!((note.text.as_str(), note.updated, note.pinned, note.subject.as_deref()), ("alpha beta", 200, true, Some("MATH 1")));
    }

    #[test]
    fn meta_on_missing_key_errors() {
        let store = Store::in_memory().unwrap();
        assert!(matches!(store.set_note_pin("note:gone", true), Err(StoreError::NoSuchNote)));
        assert!(matches!(store.set_note_subject("note:gone", Some("MATH 1")), Err(StoreError::NoSuchNote)));
        assert!(store.notes().unwrap().is_empty(), "never creates a row");
    }

    #[test]
    fn subject_refused_on_class_and_day() {
        let store = Store::in_memory().unwrap();
        store.set_note("class:MATH 1", "x", None, 100).unwrap();
        store.set_note("day:2026-09-28", "y", None, 100).unwrap();
        assert!(matches!(store.set_note_subject("class:MATH 1", Some("COMP 2")), Err(StoreError::SubjectIsFixed)));
        assert!(matches!(store.set_note_subject("day:2026-09-28", Some("COMP 2")), Err(StoreError::SubjectIsFixed)));
        store.set_note_pin("class:MATH 1", true).unwrap();
        store.set_note_pin("day:2026-09-28", true).unwrap();
        assert!(store.notes().unwrap().iter().all(|n| n.pinned && n.subject.is_none()), "any note can be pinned");
    }

    #[test]
    fn pin_and_subject_leave_with_the_note_and_outlast_sign_out() {
        let store = Store::in_memory().unwrap();
        store.set_note("note:a", "alpha", None, 100).unwrap();
        store.set_note_pin("note:a", true).unwrap();
        store.set_note_subject("note:a", Some("MATH 1")).unwrap();

        store.forget_sis().unwrap();
        let note = &store.notes().unwrap()[0];
        assert_eq!((note.pinned, note.subject.as_deref()), (true, Some("MATH 1")), "sign-out keeps them");

        store.set_note("note:a", "", None, 200).unwrap();
        store.set_note("note:a", "again", None, 300).unwrap();
        let note = &store.notes().unwrap()[0];
        assert_eq!((note.pinned, note.subject.as_deref()), (false, None), "they go with a deleted note");

        store.set_note_pin("note:a", true).unwrap();
        store.wipe().unwrap();
        assert!(store.notes().unwrap().is_empty(), "Erase everything removes them");
    }

    #[test]
    fn notes_save_update_list_newest_first_and_blank_deletes() {
        let store = Store::in_memory().unwrap();
        store.set_note("class:COMP 20073", "Quiz Friday", Some("Data Structures"), 100).unwrap();
        store.set_note("day:2026-09-28", "Bring laptop", None, 200).unwrap();
        store.set_note("class:COMP 20073", "Quiz Friday, trees", None, 300).unwrap();
        let notes = store.notes().unwrap();
        assert_eq!(notes.iter().map(|n| (n.key.as_str(), n.text.as_str(), n.updated)).collect::<Vec<_>>(), [("class:COMP 20073", "Quiz Friday, trees", 300), ("day:2026-09-28", "Bring laptop", 200)]);
        assert_eq!(notes[0].title.as_deref(), Some("Data Structures"));
        store.set_note("day:2026-09-28", "  \n ", None, 400).unwrap();
        assert_eq!(store.notes().unwrap().len(), 1);
        store.wipe().unwrap();
        assert!(store.notes().unwrap().is_empty());
    }

    #[test]
    fn chunks_go_stale_with_an_edit_or_a_model_change_and_leave_with_the_note() {
        let store = Store::in_memory().unwrap();
        store.set_note("note:a", "alpha", None, 100).unwrap();
        store.set_note("note:b", "beta", None, 100).unwrap();
        assert_eq!(store.stale_sources("m1").unwrap().len(), 2);
        store.replace_chunks("note:a", 100, "m1", &[("alpha".into(), vec![1.0, 0.0]), ("al".into(), vec![0.0, 1.0])]).unwrap();
        assert_eq!(store.stale_sources("m1").unwrap().iter().map(|n| n.key.as_str()).collect::<Vec<_>>(), ["note:b"]);
        assert_eq!(store.stale_sources("m2").unwrap().len(), 2, "another model's vectors are not reusable");
        assert_eq!(store.chunks("m1").unwrap(), [("note:a".to_string(), "alpha".to_string(), vec![1.0, 0.0]), ("note:a".to_string(), "al".to_string(), vec![0.0, 1.0])]);
        store.set_note("note:a", "alpha edited", None, 200).unwrap();
        assert_eq!(store.stale_sources("m1").unwrap().len(), 2, "an edit makes the note stale");
        store.replace_chunks("note:a", 200, "m1", &[("x".into(), vec![1.0, 0.0])]).unwrap();
        assert_eq!(store.chunks("m1").unwrap().len(), 1, "replace drops the old chunks");
        store.set_note("note:a", "", None, 300).unwrap();
        assert!(store.chunks("m1").unwrap().is_empty(), "deleting a note drops its chunks");
        store.replace_chunks("note:b", 100, "m1", &[("beta".into(), vec![1.0])]).unwrap();
        store.wipe().unwrap();
        assert!(store.chunks("m1").unwrap().is_empty());
    }

    fn deck(id: &str, name: &str, cards: &[(&str, &str)]) -> Deck {
        use crate::study::{Card, Memory};
        let cards = cards.iter().map(|(f, b)| Card { id: String::new(), front: f.to_string(), back: b.to_string(), accepted: vec![], wrong: vec![], memory: Memory::new(0) }).collect();
        Deck { id: id.into(), name: name.into(), subject: None, cards }
    }

    fn plan(topic: &str) -> Plan {
        use crate::syllabus::{Component, Item, Kind};
        Plan {
            items: vec![Item { id: "1".into(), topic: topic.into(), kind: Kind::Quiz, week: Some(3), date: None, done: false }],
            grading: vec![Component { name: "Midterm".into(), weight: 30.0, score: None }],
            target: None,
        }
    }

    #[test]
    fn cards_and_syllabus_are_sources_that_go_stale_with_an_edit_and_leave_with_their_owner() {
        let store = Store::in_memory().unwrap();
        store.save_deck(&deck("d1", "DSA", &[("Stack", "LIFO")])).unwrap();
        store.save_deck(&deck("empty", "Nothing", &[])).unwrap();
        let mut snap = Snapshot::default();
        snap.syllabus.insert("COMP 20073".into(), plan("Trees"));
        snap.syllabus.insert("MATH 1".into(), Plan::default());
        store.save(&snap).unwrap();

        let all = store.sources().unwrap();
        assert_eq!(all.iter().map(|s| (s.key.as_str(), s.title.as_str())).collect::<Vec<_>>(), [("card:d1", "Cards · DSA"), ("plan:COMP 20073", "Syllabus · COMP 20073")]);
        assert!(all[0].text.contains("Stack: LIFO") && all[1].text.contains("Week 3 · Quiz: Trees") && all[1].text.contains("Midterm 30%"));

        assert_eq!(store.stale_sources("m").unwrap().len(), 2);
        for s in &all {
            store.replace_chunks(&s.key, s.stamp, "m", &[("x".into(), vec![1.0])]).unwrap();
        }
        assert!(store.stale_sources("m").unwrap().is_empty());
        assert_eq!(store.stale_sources("other").unwrap().len(), 2, "another model's vectors are not reusable");

        store.save_deck(&deck("d1", "DSA", &[("Stack", "LIFO"), ("Queue", "FIFO")])).unwrap();
        assert_eq!(store.stale_sources("m").unwrap().iter().map(|s| s.key.as_str()).collect::<Vec<_>>(), ["card:d1"], "a new card makes the deck stale");
        snap.syllabus.insert("COMP 20073".into(), plan("Graphs"));
        store.save(&snap).unwrap();
        assert_eq!(store.stale_sources("m").unwrap().len(), 2, "a changed topic makes the plan stale");

        snap.syllabus.clear();
        store.save(&snap).unwrap();
        store.prune_chunks().unwrap();
        assert_eq!(store.chunks("m").unwrap().iter().map(|c| c.0.as_str()).collect::<Vec<_>>(), ["card:d1"], "a cleared plan drops its chunks");
        store.delete_deck("d1").unwrap();
        assert!(store.chunks("m").unwrap().is_empty(), "deleting a deck drops its chunks");

        store.save_deck(&deck("d1", "DSA", &[("Stack", "LIFO")])).unwrap();
        store.replace_chunks("card:d1", 1, "m", &[("x".into(), vec![1.0])]).unwrap();
        store.wipe().unwrap();
        assert!(store.chunks("m").unwrap().is_empty() && store.sources().unwrap().is_empty());
    }

    #[test]
    fn decks_round_trip_and_wipe() {
        use crate::study::{Card, Memory};
        let store = Store::in_memory().unwrap();
        let mut deck = Deck { id: "d1".into(), name: "DSA".into(), subject: Some("COMP 20073".into()), cards: vec![] };
        deck.cards.push(Card { id: String::new(), front: "Stack".into(), back: "LIFO".into(), accepted: vec![], wrong: vec![], memory: Memory::new(0) });
        deck.settle_new_cards(100);
        store.save_deck(&deck).unwrap();
        assert_eq!(store.deck("d1").unwrap(), Some(deck.clone()));
        assert_eq!(store.decks().unwrap()[0].cards[0].id, "1");
        assert_eq!(store.decks().unwrap()[0].cards[0].memory.due, 100);
        store.wipe().unwrap();
        assert!(store.decks().unwrap().is_empty());
    }

    fn scratch(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("intportal-store-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir.join("account.sqlite")
    }

    fn header(path: &Path) -> Vec<u8> {
        std::fs::read(path).unwrap()[..16].to_vec()
    }

    const KEY: [u8; 32] = [7; 32];

    #[test]
    fn encrypted_round_trip() {
        let path = scratch("round");
        let snap = Snapshot { host: Some("sis8.pup.edu.ph".into()), ..Snapshot::default() };
        Store::open(&path, &KEY).unwrap().save(&snap).unwrap();
        assert_eq!(Store::open(&path, &KEY).unwrap().load().unwrap(), snap);
        assert_ne!(header(&path), b"SQLite format 3\0");
    }

    #[test]
    fn the_wrong_key_is_locked_out() {
        let path = scratch("wrong");
        Store::open(&path, &KEY).unwrap().save(&Snapshot::default()).unwrap();
        assert!(matches!(Store::open(&path, &[8; 32]), Err(StoreError::Locked)));
    }

    #[test]
    fn a_plain_store_is_encrypted_in_place_and_keeps_its_rows() {
        let path = scratch("plain");
        let plain = Connection::open(&path).unwrap();
        plain.execute_batch("CREATE TABLE kv (key TEXT PRIMARY KEY, json TEXT NOT NULL); INSERT INTO kv VALUES ('host', '\"sis8.pup.edu.ph\"');").unwrap();
        drop(plain);
        assert_eq!(header(&path), b"SQLite format 3\0");

        let store = Store::open(&path, &KEY).unwrap();
        assert_eq!(store.load().unwrap().host.as_deref(), Some("sis8.pup.edu.ph"));
        assert_ne!(header(&path), b"SQLite format 3\0");
        assert!(!path.with_extension("sqlite.enc").exists());
    }

    #[test]
    fn a_half_finished_migration_is_redone() {
        let path = scratch("crash");
        let plain = Connection::open(&path).unwrap();
        plain.execute_batch("CREATE TABLE kv (key TEXT PRIMARY KEY, json TEXT NOT NULL); INSERT INTO kv VALUES ('host', '\"sis8.pup.edu.ph\"');").unwrap();
        drop(plain);
        std::fs::write(path.with_extension("sqlite.enc"), b"half a file").unwrap();

        let store = Store::open(&path, &KEY).unwrap();
        assert_eq!(store.load().unwrap().host.as_deref(), Some("sis8.pup.edu.ph"));
        assert!(!path.with_extension("sqlite.enc").exists());
    }

    #[test]
    fn the_chat_keeps_sixty_turns_and_goes_with_sign_out_and_wipe() {
        let store = Store::in_memory().unwrap();
        for i in 0..70 {
            store.add_turn(if i % 2 == 0 { "me" } else { "lar" }, &format!("t{i}"), i, i > 60, &[]).unwrap();
        }
        let all = store.turns(100).unwrap();
        assert_eq!((all.len(), all[0].text.as_str(), all[59].text.as_str()), (60, "t10", "t69"));
        assert_eq!(store.turns(2).unwrap().iter().map(|t| t.text.as_str()).collect::<Vec<_>>(), ["t68", "t69"], "oldest first");
        assert!(store.turns(1).unwrap()[0].ask);
        store.forget_sis().unwrap();
        assert!(store.turns(5).unwrap().is_empty(), "LAR may have quoted grades");
        store.add_turn("me", "x", 1, false, &[]).unwrap();
        store.wipe().unwrap();
        assert!(store.turns(5).unwrap().is_empty());
    }
    #[test]
    fn c15a_21st_photo_refused() {
        let store = Store::in_memory().unwrap();
        for n in 0..20 {
            store.add_photo("note:a", &NewPhoto { w: 10, h: 10, bytes: &[n] }, None, None, 100 + i64::from(n)).unwrap();
        }
        assert!(matches!(store.add_photo("note:a", &NewPhoto { w: 10, h: 10, bytes: &[1] }, None, None, 200), Err(StoreError::TooManyPhotos)));
        assert_eq!(store.photos("note:a").unwrap().len(), 20);
        store.add_photo("note:b", &NewPhoto { w: 10, h: 10, bytes: &[1] }, None, None, 200).unwrap();
        store.set_note("note:c", "x", None, 150).unwrap();
        store.add_photo("note:c", &NewPhoto { w: 10, h: 10, bytes: &[1] }, None, None, 300).unwrap();
        assert_eq!(store.notes().unwrap()[0].key, "note:c", "adding moves the note up");
    }

    #[test]
    fn c17_note_delete_removes_photos() {
        let store = Store::in_memory().unwrap();
        store.set_note("note:a", "words", None, 100).unwrap();
        store.replace_chunks("note:a", 100, "m", &[("words".into(), vec![1.0])]).unwrap();
        let p = store.add_photo("note:a", &NewPhoto { w: 4, h: 3, bytes: &[1, 2, 3] }, None, None, 110).unwrap();
        store.add_photo("note:b", &NewPhoto { w: 4, h: 3, bytes: &[9] }, None, None, 110).unwrap();
        assert_eq!(store.photo_bytes(p.id).unwrap(), [1, 2, 3]);
        store.forget_sis().unwrap();
        assert_eq!(store.photos("note:a").unwrap().len(), 1, "sign-out keeps photos");
        store.delete_note("note:a").unwrap();
        assert!(store.photos("note:a").unwrap().is_empty() && store.chunks("m").unwrap().is_empty());
        assert_eq!(store.photos("note:b").unwrap().len(), 1, "another note's photos stay");
        store.wipe().unwrap();
        assert!(store.photos("note:b").unwrap().is_empty(), "Erase everything removes them");
    }

    #[test]
    fn c17c_kept_row_drops_its_chunks() {
        let store = Store::in_memory().unwrap();
        store.set_note("note:a", "secret words", None, 100).unwrap();
        store.add_photo("note:a", &NewPhoto { w: 4, h: 3, bytes: &[1] }, None, None, 110).unwrap();
        store.replace_chunks("note:a", 110, "m", &[("secret words".into(), vec![1.0])]).unwrap();
        store.set_note("note:a", " ", None, 200).unwrap();
        assert!(store.chunks("m").unwrap().is_empty(), "LAR can't cite erased words");
        assert!(store.sources().unwrap().is_empty(), "nothing to read");
    }

    #[test]
    fn c17c_blank_keeps_a_note_with_photos() {
        let store = Store::in_memory().unwrap();
        store.set_note("note:a", "words", Some("Name"), 100).unwrap();
        let p = store.add_photo("note:a", &NewPhoto { w: 4, h: 3, bytes: &[1] }, None, None, 110).unwrap();
        store.set_note("note:a", "", None, 200).unwrap();
        let n = &store.notes().unwrap()[0];
        assert_eq!((n.text.as_str(), n.photos, n.title.as_deref()), ("", 1, Some("Name")));
        store.delete_photo(p.id).unwrap();
        store.set_note("note:a", "", None, 300).unwrap();
        assert!(store.notes().unwrap().is_empty(), "no photos left, blank deletes");
    }

    #[test]
    fn c17c_first_photo_creates_the_row() {
        let store = Store::in_memory().unwrap();
        store.add_photo("note:new", &NewPhoto { w: 4, h: 3, bytes: &[1] }, Some("Trip"), None, 100).unwrap();
        let n = &store.notes().unwrap()[0];
        assert_eq!((n.key.as_str(), n.text.as_str(), n.title.as_deref(), n.photos, n.updated), ("note:new", "", Some("Trip"), 1, 100));
        assert!(crate::notes::markdown(&store.notes().unwrap()).is_empty(), "export skips the empty section");
    }

    #[test]
    fn c17d_after_class_needs_text() {
        let store = Store::in_memory().unwrap();
        store.add_photo("class:MATH 1", &NewPhoto { w: 4, h: 3, bytes: &[1] }, None, None, 100).unwrap();
        assert!(crate::notes::class_codes_with_text(&store.notes().unwrap()).is_empty());
        store.set_note("class:MATH 2", "Quiz", None, 100).unwrap();
        assert_eq!(crate::notes::class_codes_with_text(&store.notes().unwrap()), ["MATH 2"]);
    }

    #[test]
    fn photos_zip_and_thumbs_and_last_photo_cleanup() {
        let store = Store::in_memory().unwrap();
        store.set_note("note:a", "words", Some("Trip"), 100).unwrap();
        let p = store.add_photo("note:a", &NewPhoto { w: 4, h: 3, bytes: &[1, 2] }, None, Some("MATH 1"), 110).unwrap();
        assert_eq!(store.notes().unwrap()[0].subject.as_deref(), Some("MATH 1"));
        assert_eq!(store.photo_thumb(p.id).unwrap(), [1, 2], "no thumb yet: the photo itself");
        store.set_photo_thumb(p.id, &[7]).unwrap();
        assert_eq!(store.photo_thumb(p.id).unwrap(), [7]);
        let mut z = zip::ZipArchive::new(std::io::Cursor::new(store.export_zip(Some("note:a")).unwrap())).unwrap();
        let names: Vec<_> = (0..z.len()).map(|i| z.name_for_index(i).unwrap().unwrap().to_string()).collect();
        assert!(names.contains(&"notes.md".to_string()) && names.contains(&"photos/Trip 1.jpg".to_string()), "{names:?}");
        let mut md = String::new();
        std::io::Read::read_to_string(&mut z.by_name("notes.md").unwrap(), &mut md).unwrap();
        assert!(md.contains("words"));
        // A stale embed can't write erased words back.
        store.set_note("note:a", "", None, 200).unwrap();
        store.replace_chunks("note:a", 110, "m", &[("words".into(), vec![1.0])]).unwrap();
        assert!(store.chunks("m").unwrap().is_empty());
        store.delete_photo(p.id).unwrap();
        assert!(store.notes().unwrap().is_empty(), "no text, no photos: the row goes");
    }
    #[test]
    fn c14_lar_changes_are_undone_until_the_student_edits_the_note() {
        let store = Store::in_memory().unwrap();
        store.set_note("note:a", "Quiz Friday", Some("Math"), 100).unwrap();
        store.set_note_subject("note:a", Some("MATH 101")).unwrap();
        store.set_note_pin("note:a", true).unwrap();
        store.lar_change("note:a", &LarChange::Text("Quiz Monday".into()), 200).unwrap();
        assert_eq!(store.notes().unwrap()[0].text, "Quiz Monday");
        assert_eq!(store.undo_keys().unwrap(), vec!["note:a".to_string()]);
        store.undo_lar("note:a").unwrap();
        let n = &store.notes().unwrap()[0];
        assert_eq!((n.text.as_str(), n.title.as_deref(), n.subject.as_deref(), n.pinned, n.updated), ("Quiz Friday", Some("Math"), Some("MATH 101"), true, 100));
        assert!(matches!(store.undo_lar("note:a"), Err(StoreError::NothingToUndo)), "one step only");

        // A rename, then the student's own edit: nothing to undo any more.
        store.lar_change("note:a", &LarChange::Title("Midterm".into()), 300).unwrap();
        assert_eq!(store.notes().unwrap()[0].title.as_deref(), Some("Midterm"));
        store.set_note("note:a", "Quiz Friday, bring ID", None, 400).unwrap();
        assert!(store.undo_keys().unwrap().is_empty());

        // A delete comes back whole.
        store.lar_change("note:a", &LarChange::Delete, 500).unwrap();
        assert!(store.notes().unwrap().is_empty());
        store.undo_lar("note:a").unwrap();
        let n = &store.notes().unwrap()[0];
        assert_eq!((n.text.as_str(), n.title.as_deref(), n.subject.as_deref(), n.pinned), ("Quiz Friday, bring ID", Some("Midterm"), Some("MATH 101"), true));

        assert!(matches!(store.lar_change("note:zz", &LarChange::Delete, 1), Err(StoreError::NoSuchNote)));
    }

    fn lar_note() -> Store {
        let store = Store::in_memory().unwrap();
        store.set_note("note:a", "Quiz Friday", Some("Math"), 100).unwrap();
        store.set_note_subject("note:a", Some("MATH 101")).unwrap();
        store.set_note_pin("note:a", true).unwrap();
        store
    }
    fn lar_row(store: &Store) -> (String, Option<String>, Option<String>, bool, i64) {
        let n = store.notes().unwrap().into_iter().find(|n| n.key == "note:a").unwrap();
        (n.text, n.title, n.subject, n.pinned, n.updated)
    }

    #[test]
    fn b_a_text_change_sets_the_text_drops_its_search_chunks_and_undo_brings_it_all_back() {
        let store = lar_note();
        store.replace_chunks("note:a", 100, "m", &[("Quiz Friday".into(), vec![1.0])]).unwrap();
        store.lar_change("note:a", &LarChange::Text("Quiz Monday".into()), 200).unwrap();
        assert_eq!(lar_row(&store), ("Quiz Monday".into(), Some("Math".into()), Some("MATH 101".into()), true, 200));
        assert!(store.chunks("m").unwrap().is_empty(), "search must not read the old words");
        store.undo_lar("note:a").unwrap();
        assert_eq!(lar_row(&store), ("Quiz Friday".into(), Some("Math".into()), Some("MATH 101".into()), true, 100));
    }

    #[test]
    fn b_a_title_change_keeps_the_text_and_undo_restores_the_old_title() {
        let store = lar_note();
        store.lar_change("note:a", &LarChange::Title("Midterm".into()), 200).unwrap();
        assert_eq!(lar_row(&store), ("Quiz Friday".into(), Some("Midterm".into()), Some("MATH 101".into()), true, 200));
        store.undo_lar("note:a").unwrap();
        assert_eq!(lar_row(&store).1.as_deref(), Some("Math"));
    }

    #[test]
    fn b_a_move_sets_or_clears_the_subject_and_undo_puts_it_back() {
        let store = lar_note();
        store.lar_change("note:a", &LarChange::Subject(Some(" COMP 20073 ".into())), 200).unwrap();
        assert_eq!(lar_row(&store).2.as_deref(), Some("COMP 20073"), "trimmed");
        store.lar_change("note:a", &LarChange::Subject(None), 300).unwrap();
        assert_eq!(lar_row(&store).2, None);
        store.undo_lar("note:a").unwrap();
        assert_eq!(lar_row(&store).2.as_deref(), Some("COMP 20073"), "undo goes back one step only");
        store.lar_change("note:a", &LarChange::Subject(Some("   ".into())), 400).unwrap();
        assert_eq!(lar_row(&store).2, None, "a blank subject clears it");
    }

    #[test]
    fn b_only_a_freeform_note_can_move_and_a_refused_change_leaves_nothing_to_undo() {
        let store = Store::in_memory().unwrap();
        store.set_note("class:MATH 101", "Quiz", None, 100).unwrap();
        assert!(matches!(store.lar_change("class:MATH 101", &LarChange::Subject(Some("COMP".into())), 200), Err(StoreError::SubjectIsFixed)));
        assert!(store.undo_keys().unwrap().is_empty());
        assert!(matches!(store.lar_change("note:zz", &LarChange::Text("x".into()), 200), Err(StoreError::NoSuchNote)));
        assert!(store.undo_keys().unwrap().is_empty(), "no snapshot of a note that isn't there");
    }

    #[test]
    fn b_only_lars_last_change_to_a_note_is_kept() {
        let store = lar_note();
        store.lar_change("note:a", &LarChange::Text("B".into()), 200).unwrap();
        store.lar_change("note:a", &LarChange::Text("C".into()), 300).unwrap();
        store.undo_lar("note:a").unwrap();
        assert_eq!(lar_row(&store).0, "B");
        assert!(matches!(store.undo_lar("note:a"), Err(StoreError::NothingToUndo)));
    }

    #[test]
    fn b_a_note_with_photos_cannot_be_deleted_by_lar() {
        let store = lar_note();
        store.add_photo("note:a", &NewPhoto { w: 4, h: 3, bytes: &[1] }, None, None, 110).unwrap();
        assert!(matches!(store.lar_change("note:a", &LarChange::Delete, 200), Err(StoreError::HasPhotos)));
        assert_eq!(lar_row(&store).0, "Quiz Friday");
        assert!(store.undo_keys().unwrap().is_empty());
        // Other changes to a note with photos are fine.
        store.lar_change("note:a", &LarChange::Title("Trip".into()), 300).unwrap();
        assert_eq!(lar_row(&store).1.as_deref(), Some("Trip"));
    }

    #[test]
    fn b_undoing_a_delete_brings_back_the_key_title_subject_and_pin_and_search_rebuilds() {
        let store = lar_note();
        store.replace_chunks("note:a", 100, "m", &[("Quiz Friday".into(), vec![1.0])]).unwrap();
        store.lar_change("note:a", &LarChange::Delete, 200).unwrap();
        assert!(store.notes().unwrap().is_empty());
        assert!(store.chunks("m").unwrap().is_empty());
        assert_eq!(store.undo_keys().unwrap(), ["note:a"], "a deleted note can still be undone");
        store.undo_lar("note:a").unwrap();
        assert_eq!(lar_row(&store), ("Quiz Friday".into(), Some("Math".into()), Some("MATH 101".into()), true, 100));
        assert!(store.undo_keys().unwrap().is_empty());
    }

    #[test]
    fn b_the_students_own_edit_clears_only_that_notes_undo() {
        let store = lar_note();
        store.set_note("note:b", "Other", None, 100).unwrap();
        store.lar_change("note:a", &LarChange::Text("A2".into()), 200).unwrap();
        store.lar_change("note:b", &LarChange::Text("B2".into()), 200).unwrap();
        let mut keys = store.undo_keys().unwrap();
        keys.sort();
        assert_eq!(keys, ["note:a", "note:b"]);
        store.set_note("note:a", "A3", None, 300).unwrap();
        assert_eq!(store.undo_keys().unwrap(), ["note:b"]);
        assert!(matches!(store.undo_lar("note:a"), Err(StoreError::NothingToUndo)));
        assert_eq!(lar_row(&store).0, "A3", "the student's words stay");
    }

    #[test]
    fn b_undo_with_no_change_made_says_so() {
        let store = lar_note();
        assert!(matches!(store.undo_lar("note:a"), Err(StoreError::NothingToUndo)));
        assert!(matches!(store.undo_lar("note:zz"), Err(StoreError::NothingToUndo)));
        assert!(store.undo_keys().unwrap().is_empty());
    }

    #[test]
    fn c25_keep_going_lengthens_the_last_answer_it_stored() {
        let store = Store::in_memory().unwrap();
        store.add_turn("me", "explain recursion", 1, true, &[]).unwrap();
        store.add_turn("lar", "Recursion is", 1, true, &[]).unwrap();
        store.extend_last_turn("Recursion is a function calling itself.").unwrap();
        assert_eq!(store.turns(5).unwrap().last().unwrap().text, "Recursion is a function calling itself.");
    }

    #[test]
    fn c25_extend_last_turn_changes_only_lars_latest_answer() {
        let store = Store::in_memory().unwrap();
        store.add_turn("me", "what is a heap", 1, true, &[]).unwrap();
        store.add_turn("lar", "A tree.", 1, true, &[]).unwrap();
        store.add_turn("me", "explain recursion", 2, true, &[]).unwrap();
        store.add_turn("lar", "Recursion is", 2, true, &[]).unwrap();
        store.extend_last_turn("Recursion is a function calling itself.").unwrap();
        let t = store.turns(10).unwrap();
        let texts: Vec<&str> = t.iter().map(|t| t.text.as_str()).collect();
        assert_eq!(texts, ["what is a heap", "A tree.", "explain recursion", "Recursion is a function calling itself."], "the earlier answers and the question stay");
        store.add_turn("me", "thanks", 3, true, &[]).unwrap();
        store.extend_last_turn("Recursion is a function calling itself, on a smaller input.").unwrap();
        let t = store.turns(10).unwrap();
        assert_eq!(t.last().unwrap().text, "thanks", "a student's turn after it is never rewritten");
        assert_eq!(t[3].text, "Recursion is a function calling itself, on a smaller input.");
        assert_eq!(t.len(), 5);
    }

    #[test]
    fn c25_extend_last_turn_with_no_answer_yet_changes_nothing_and_is_not_an_error() {
        let store = Store::in_memory().unwrap();
        store.extend_last_turn("x").unwrap();
        store.add_turn("me", "hi", 1, true, &[]).unwrap();
        store.extend_last_turn("x").unwrap();
        assert_eq!(store.turns(5).unwrap()[0].text, "hi");
    }

    #[test]
    fn c25_a_lengthened_answer_keeps_its_source_chips() {
        let store = Store::in_memory().unwrap();
        store.add_turn("lar", "A heap is", 1, true, &[]).unwrap();
        let before = store.turns(1).unwrap().remove(0);
        store.extend_last_turn("A heap is a tree.").unwrap();
        let after = store.turns(1).unwrap().remove(0);
        assert_eq!((after.role.as_str(), after.at, after.ask, after.sources.len()), (before.role.as_str(), before.at, before.ask, before.sources.len()));
    }

    // QA, spec 062: no note text outlives Erase everything, a restore or the student's delete.
    #[test]
    fn b_erase_restore_and_delete_leave_no_undo_behind() {
        let store = lar_note();
        store.lar_change("note:a", &LarChange::Text("Quiz Monday".into()), 200).unwrap();
        store.delete_note("note:a").unwrap();
        assert!(store.undo_keys().unwrap().is_empty(), "delete");
        let store = lar_note();
        store.lar_change("note:a", &LarChange::Text("Quiz Monday".into()), 200).unwrap();
        let backup = Backup::make(&store, "2024-00001-MN-0", [7; 16], vec![], 0).unwrap();
        store.restore(&backup).unwrap();
        assert!(store.undo_keys().unwrap().is_empty(), "restore");
        store.lar_change("note:a", &LarChange::Text("Quiz Tuesday".into()), 300).unwrap();
        store.wipe().unwrap();
        assert!(store.undo_keys().unwrap().is_empty(), "wipe");
    }
}
