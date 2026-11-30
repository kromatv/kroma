use time::Weekday;

use super::board::{Board, Draft};
use super::context::{Context, PartOfDay};
use super::fixtures::{film, seed, seed_many, viewer, Film};
use super::{band, BandAsk, Browse};
use crate::model::{Layout, SectionItem};
use crate::services::reco::genre::{COMEDY, DRAMA, FAMILY};
use crate::services::reco::Viewer;
use crate::state::SharedState;
use crate::test_support::{self, now_secs};

const DAY: i64 = 86_400;

struct On {
    month: u8,
    odd_day: bool,
    turn: i64,
}

fn series(state: &SharedState, n: usize) {
    for i in 0..n {
        let id = format!("s{i}");
        test_support::seed_show_episode(state, &id, &format!("{id}-e1"));
        let meta = serde_json::json!({
            "tmdbId": 900_000 + i,
            "tmdbUrl": "x",
            "title": id,
            "overview": "A story told over seasons.",
            "backdropUrl": "/b.webp",
            "rating": 7.0,
            "genres": [],
            "tmdbGenreIds": [DRAMA],
        });
        let conn = state.db.get().unwrap();
        conn.execute("UPDATE shows SET metadata = json(?1) WHERE id = ?2", [meta.to_string(), id])
            .unwrap();
    }
}

fn bands(state: &SharedState, user: &str, on: &On) -> (Option<Draft>, Option<Draft>) {
    let today = now_secs().div_euclid(DAY);
    let day = today + i64::from((today % 2 == 1) != on.odd_day) + 2 * on.turn;
    let catalog = state.home.catalog.get(state, &state.db);
    let reader = Viewer::read(state, &state.db, &catalog, user, day * DAY + DAY / 2);
    let ctx = Context {
        month: on.month,
        weekday: Weekday::Saturday,
        part_of_day: PartOfDay::Afternoon,
        in_progress: Vec::new(),
    };
    let board = Board::new(state, &state.db, "en", &catalog, &reader, &ctx);
    (board.band(Browse::Movies), board.band(Browse::Shows))
}

fn all_start_with(draft: &Draft, prefix: char) -> bool {
    !draft.ids.is_empty() && draft.ids.iter().all(|id| id.starts_with(prefix))
}

#[test]
fn on_a_title_day_each_page_features_one_title_of_its_own_kind() {
    let state = test_support::test_state();
    seed_many(&state, "f", 6, &[COMEDY]);
    series(&state, 3);
    let user = viewer(&state, "ada");

    let (films, shows) = bands(&state, &user, &On { month: 3, odd_day: true, turn: 0 });

    let films = films.expect("a films band");
    let shows = shows.expect("a series band");
    assert_eq!((films.layout, films.cap), (Layout::Spotlight, 1));
    assert_eq!(shows.layout, Layout::Spotlight);
    assert!(all_start_with(&films, 'f'), "{:?}", films.ids);
    assert!(all_start_with(&shows, 's'), "{:?}", shows.ids);
}

#[test]
fn the_title_a_page_features_turns_from_one_title_day_to_the_next() {
    let state = test_support::test_state();
    seed_many(&state, "f", 6, &[COMEDY]);
    let user = viewer(&state, "ada");

    let (first, _) = bands(&state, &user, &On { month: 3, odd_day: true, turn: 0 });
    let (next, _) = bands(&state, &user, &On { month: 3, odd_day: true, turn: 1 });

    assert_ne!(first.unwrap().ids[0], next.unwrap().ids[0]);
}

#[test]
fn on_a_collection_day_a_page_features_the_season_when_it_holds_enough_of_its_kind() {
    let state = test_support::test_state();
    for n in 0..7 {
        let id = format!("f{n}");
        seed(&state, Film { overview: "A family saves Christmas with Santa Claus.", ..film(&id, &[FAMILY, COMEDY]) });
    }
    seed_many(&state, "family", 8, &[FAMILY, COMEDY]);
    series(&state, 2);
    state.search.reindex_from_db(&state.db).unwrap();
    let user = viewer(&state, "noel");

    let (films, shows) = bands(&state, &user, &On { month: 12, odd_day: false, turn: 0 });

    let films = films.expect("a films band");
    assert_eq!((films.id.as_str(), films.layout), ("themed:christmas", Layout::Collection));
    assert!(films.reason.is_some());
    let shows = shows.expect("a series band");
    assert_eq!(shows.layout, Layout::Spotlight);
    assert!(all_start_with(&shows, 's'), "{:?}", shows.ids);
}

#[test]
fn a_page_with_nothing_of_its_kind_has_no_band() {
    let state = test_support::test_state();
    seed_many(&state, "f", 6, &[COMEDY]);
    let user = viewer(&state, "ada");
    let ask = |browse| BandAsk { user_id: &user, locale: "en", browse };

    let films = band(&state, &state.db, ask(Browse::Movies)).expect("a films band");
    let shows = band(&state, &state.db, ask(Browse::Shows));

    assert!(films.items.iter().all(|item| matches!(item, SectionItem::Movie { .. })));
    assert!(!films.items.is_empty());
    assert!(shows.is_none());
}
