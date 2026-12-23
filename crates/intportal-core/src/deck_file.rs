//! A deck as a file to send to a classmate (spec 066 C24): `.ipdeck`, which is JSON with the text of the cards
//! and nothing about who made it or how well they know it. What comes in is a stranger's file, so it is
//! checked before anything is kept.

use crate::study::{Card, Deck, Memory};
use serde::{Deserialize, Serialize};

const APP: &str = "intportal-deck";
/// Bump when the file changes shape in a way an older app can't read.
const VERSION: u64 = 1;
pub const MAX_CARDS: usize = 500;
/// 500 cards of about 2,000 characters. Anything bigger is refused before it's read.
pub const MAX_BYTES: usize = 1024 * 1024;
const NAME: usize = 80;

#[derive(Serialize, Deserialize)]
struct File {
    app: String,
    version: u64,
    name: String,
    cards: Vec<FileCard>,
}

#[derive(Serialize, Deserialize)]
struct FileCard {
    front: String,
    back: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    accepted: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    wrong: Vec<String>,
}

#[derive(Debug, PartialEq, thiserror::Error)]
pub enum DeckFileError {
    #[error("That file isn't an IntPortal deck.")]
    NotADeck,
    #[error("That deck is from a newer IntPortal. Update the app, then try again.")]
    Newer,
    #[error("This deck has no cards to send yet.")]
    Empty,
    #[error("A deck file holds 500 cards at most.")]
    TooMany,
    #[error("This deck is too long to send as a file.")]
    TooBig,
}

/// The deck as the text of a file.
pub fn write(deck: &Deck) -> Result<String, DeckFileError> {
    match deck.cards.len() {
        0 => return Err(DeckFileError::Empty),
        1..=MAX_CARDS => {}
        _ => return Err(DeckFileError::TooMany),
    }
    let cards = deck.cards.iter().map(|c| FileCard { front: c.front.clone(), back: c.back.clone(), accepted: c.accepted.clone(), wrong: c.wrong.clone() }).collect();
    let text = serde_json::to_string(&File { app: APP.into(), version: VERSION, name: deck.name.clone(), cards }).expect("strings always serialise");
    if text.len() > MAX_BYTES { Err(DeckFileError::TooBig) } else { Ok(text) }
}

/// A new deck from the text of a file, with no ids and no subject, and every card new. The student sees it
/// before it is saved.
pub fn read(text: &str) -> Result<Deck, DeckFileError> {
    use DeckFileError::{Newer, NotADeck};
    if text.len() > MAX_BYTES {
        return Err(NotADeck);
    }
    let v: serde_json::Value = serde_json::from_str(text).map_err(|_| NotADeck)?;
    if v["app"] != APP {
        return Err(NotADeck);
    }
    if v["version"].as_u64().is_some_and(|n| n > VERSION) {
        return Err(Newer);
    }
    let file: File = serde_json::from_value(v).map_err(|_| NotADeck)?;
    if file.version == 0 || file.cards.len() > MAX_CARDS {
        return Err(NotADeck);
    }
    let texts = |list: Vec<String>| list.iter().map(|t| t.trim().to_string()).filter(|t| !t.is_empty()).collect::<Vec<_>>();
    let cards: Vec<Card> = file
        .cards
        .into_iter()
        .map(|c| Card {
            id: String::new(),
            front: c.front.trim().into(),
            back: c.back.trim().into(),
            accepted: texts(c.accepted),
            // A quiz needs all three or none (062 C16).
            wrong: Some(texts(c.wrong)).filter(|w| w.len() == 3).unwrap_or_default(),
            memory: Memory::new(0),
        })
        .filter(|c| !c.front.is_empty() && !c.back.is_empty())
        .collect();
    let name: String = file.name.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(NAME).collect();
    if cards.is_empty() || name.is_empty() {
        return Err(NotADeck);
    }
    Ok(Deck { id: String::new(), name, subject: None, cards })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::study::{review, Rating};

    fn deck(n: usize) -> Deck {
        let card = |i: usize| Card { id: i.to_string(), front: format!("Ñ{i}"), back: format!("b\n{i}"), accepted: vec!["other".into()], wrong: vec!["x".into(), "y".into(), "z".into()], memory: review(&Memory::new(5), Rating::Easy, 1_790_000_000) };
        Deck { id: "my-id".into(), name: "OOP midterm".into(), subject: Some("COMP 001".into()), cards: (1..=n).map(card).collect() }
    }
    fn json(patch: serde_json::Value) -> String {
        let mut v = serde_json::json!({ "app": "intportal-deck", "version": 1, "name": "D", "cards": [{ "front": "a", "back": "b" }] });
        v.as_object_mut().unwrap().extend(patch.as_object().unwrap().clone());
        v.to_string()
    }

    #[test]
    fn c24_a_deck_comes_back_as_a_copy_with_fresh_memory() {
        let mut d = read(&write(&deck(2)).unwrap()).unwrap();
        d.settle_new_cards(77);
        assert_eq!((d.id.as_str(), d.name.as_str(), d.subject.as_deref(), d.cards.len()), ("", "OOP midterm", None, 2));
        let c = &d.cards[1];
        assert_eq!((c.id.as_str(), c.front.as_str(), c.back.as_str(), c.accepted.len(), c.wrong.len()), ("2", "Ñ2", "b\n2", 1, 3));
        assert_eq!((c.memory.reps, c.memory.last_review, c.memory.due), (0, None, 77));
    }

    #[test]
    fn c24_the_file_says_nothing_about_the_student() {
        let v: serde_json::Value = serde_json::from_str(&write(&deck(1)).unwrap()).unwrap();
        let keys = |v: &serde_json::Value| v.as_object().unwrap().keys().cloned().collect::<Vec<_>>();
        assert_eq!((keys(&v), keys(&v["cards"][0])), (vec!["app".into(), "cards".into(), "name".into(), "version".into()], vec!["accepted".into(), "back".into(), "front".into(), "wrong".into()]));
    }

    #[test]
    fn c24_at_most_500_cards_and_a_megabyte() {
        assert!(write(&deck(500)).is_ok());
        assert_eq!((write(&deck(501)), write(&deck(0))), (Err(DeckFileError::TooMany), Err(DeckFileError::Empty)));
        let mut long = deck(1);
        long.cards[0].back = "x".repeat(MAX_BYTES);
        assert_eq!(write(&long), Err(DeckFileError::TooBig));
        let card = serde_json::json!({ "front": "a", "back": "b" });
        assert_eq!(read(&json(serde_json::json!({ "cards": vec![card.clone(); 500] }))).unwrap().cards.len(), 500);
        assert_eq!(read(&json(serde_json::json!({ "cards": vec![card; 501] }))), Err(DeckFileError::NotADeck));
        assert_eq!(read(&json(serde_json::json!({ "name": "x".repeat(MAX_BYTES) }))), Err(DeckFileError::NotADeck));
    }

    #[test]
    fn errors_a_broken_or_hostile_file_is_not_a_deck() {
        let backup = r#"{"app":"intportal","version":1,"cards":[{"front":"a","back":"b"}],"name":"D"}"#;
        let deep = "[".repeat(200_000);
        for bad in ["", "null", "[]", "{", "\u{feff}", backup, deep.as_str()] {
            assert_eq!(read(bad), Err(DeckFileError::NotADeck), "{}", &bad[..bad.len().min(40)]);
        }
        for patch in [
            serde_json::json!({ "version": 0 }),
            serde_json::json!({ "version": -1 }),
            serde_json::json!({ "version": "1" }),
            serde_json::json!({ "name": " \n" }),
            serde_json::json!({ "name": 5 }),
            serde_json::json!({ "cards": [] }),
            serde_json::json!({ "cards": [{ "front": " ", "back": "b" }] }),
            serde_json::json!({ "cards": [{ "front": "a" }] }),
            serde_json::json!({ "cards": [{ "front": "a", "back": { "html": "x" } }] }),
        ] {
            assert_eq!(read(&json(patch.clone())), Err(DeckFileError::NotADeck), "{patch}");
        }
        assert_eq!(read(&json(serde_json::json!({ "version": 2, "cards": "new shape" }))), Err(DeckFileError::Newer));
    }

    #[test]
    fn c24_what_the_file_adds_is_ignored() {
        let d = read(&json(serde_json::json!({
            "id": "someone-elses", "subject": "COMP 001", "name": format!("  My\n deck {}", "x".repeat(200)),
            "cards": [{ "id": "9", "front": " a ", "back": "b", "accepted": ["", " c "], "wrong": ["1", "2"], "memory": { "due": 9e9, "reps": 50 } }, { "front": "", "back": "b" }],
        }))).unwrap();
        assert_eq!((d.id.as_str(), d.subject, d.name.chars().count(), &d.name[..8], d.cards.len()), ("", None, 80, "My deck ", 1));
        let c = &d.cards[0];
        assert_eq!((c.id.as_str(), c.front.as_str(), &c.accepted, c.wrong.len(), c.memory.reps), ("", "a", &vec!["c".to_string()], 0, 0));
    }
}
