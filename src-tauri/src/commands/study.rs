use crate::*;

#[derive(Serialize)]
pub struct DeckSummary {
    id: String,
    name: String,
    subject: Option<String>,
    cards: usize,
    due: usize,
    /// Share of cards known for a week or more, 0 to 1 (050 C9).
    mastery: f64,
    /// Cards due on each of the next seven days, today first (050 C10).
    forecast: [u32; 7],
}

#[derive(Serialize)]
pub struct StudyOverview {
    decks: Vec<DeckSummary>,
    due: usize,
    streak: u32,
    reviews_today: u32,
    /// Reviews on each of the last seven days, oldest first (#239).
    week: [u32; 7],
}

/// Every deck with its due count, and the streak as of `today`.
#[tauri::command(async)]
pub fn study(state: tauri::State<'_, AppState>, today: Date, utc_offset: Option<i32>) -> Res<StudyOverview> {
    let offset = utc_offset.unwrap_or(MANILA_OFFSET);
    let store = state.store.lock().unwrap();
    let now = unix_now();
    let decks: Vec<DeckSummary> = store
        .decks()
        .map_err(err)?
        .into_iter()
        .map(|d| DeckSummary {
            due: d.due(now),
            cards: d.cards.len(),
            mastery: study::mastery(&d.cards),
            forecast: study::forecast_7(&d.cards, today, offset),
            id: d.id,
            name: d.name,
            subject: d.subject,
        })
        .collect();
    let days = store.study_days().map_err(err)?;
    Ok(StudyOverview { due: decks.iter().map(|d| d.due).sum(), decks, streak: study_log::streak(&days, &store.habit().map_err(err)?, today).days, reviews_today: study_log::so_far(&days, today).answers, week: study_log::week(&days, today) })
}

#[tauri::command(async)]
pub fn deck(state: tauri::State<'_, AppState>, id: String) -> Res<Deck> {
    state.store.lock().unwrap().deck(&id).map_err(err)?.ok_or_else(|| "That deck is gone.".to_string())
}

/// Creates or replaces a deck; new cards (empty id) are numbered and due now.
#[tauri::command(async)]
pub fn save_deck(state: tauri::State<'_, AppState>, mut deck: Deck) -> Res<Deck> {
    if deck.name.trim().is_empty() {
        return Err("Give the deck a name.".into());
    }
    deck.cards.retain(|c| !c.front.trim().is_empty() && !c.back.trim().is_empty());
    deck.settle_new_cards(unix_now());
    state.store.lock().unwrap().save_deck(&deck).map_err(err)?;
    Ok(deck)
}

#[tauri::command(async)]
pub fn delete_deck(state: tauri::State<'_, AppState>, id: String) -> Res<()> {
    state.store.lock().unwrap().delete_deck(&id).map_err(err)
}

/// Pasted "front - back" lines as unsaved cards, for review before adding.
#[tauri::command(async)]
pub fn parse_cards(text: String) -> Vec<Card> {
    study::parse_cards(&text)
        .into_iter()
        .map(|(front, back)| Card { id: String::new(), front, back, accepted: vec![], wrong: vec![], memory: Memory::new(0) })
        .collect()
}

/// Saves one answer. It always counts toward the day; `practice` leaves the card's schedule alone.
#[tauri::command(async)]
#[allow(clippy::too_many_arguments)] // one flat call from the UI
pub fn review_card(state: tauri::State<'_, AppState>, deck_id: String, card_id: String, rating: Rating, today: Date, utc_offset: i32, face: Face, ms: u32, practice: bool) -> Res<Card> {
    let store = state.store.lock().unwrap();
    let mut deck = store.deck(&deck_id).map_err(err)?.ok_or("That deck is gone.")?;
    let card = deck.cards.iter_mut().find(|c| c.id == card_id).ok_or("That card is gone.")?;
    let at = unix_now();
    let kind = Kind::of(practice, card);
    if !practice {
        card.memory = study::review(&card.memory, rating, at);
    }
    let card = card.clone();
    let e = StudyEvent { id: String::new(), at, day: today, utc_offset, deck: deck_id, card: card_id, face, kind, rating, ms };
    store.answer((!practice).then_some(&deck), e).map_err(err)?;
    Ok(card)
}

/// The best score for a deck, or `all`, before this one. A `score` that beats it is kept.
#[tauri::command(async)]
pub fn study_best(state: tauri::State<'_, AppState>, deck: String, score: u32) -> Res<u32> {
    state.store.lock().unwrap().beat(&deck, score).map_err(err)
}

/// Seconds until the next review for each rating, Again to Easy (#268).
#[tauri::command]
pub fn review_preview(memory: Memory) -> [i64; 4] {
    study::preview(&memory, unix_now())
}

#[tauri::command(async)]
pub fn check_answer(card: Card, typed: String) -> bool {
    study::is_correct(&typed, &card)
}

#[tauri::command(async)]
pub fn distractors(cards: Vec<Card>, index: usize, seed: usize) -> Res<Vec<String>> {
    if index >= cards.len() {
        return Err("No such card.".into());
    }
    Ok(study::distractors(&cards, index, 3, seed))
}
