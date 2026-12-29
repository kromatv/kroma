use std::collections::{HashSet, VecDeque};

use time::Weekday;

use super::board::{Board, Draft};
use super::browse::{interleave, next_shape, TITLE_FIRST};
use super::context::{Context, PartOfDay};
use super::fixtures::{film, seed, seed_many, viewer, Film};
use super::{bands, BandAsk, Browse, BrowseSort};
use crate::model::{Layout, SectionItem};
use crate::services::reco::genre::{COMEDY, DRAMA, FAMILY};
use crate::services::reco::Viewer;
use crate::state::SharedState;
use crate::test_support;
use kroma_primitives::now_secs;

const DAY: i64 = 86_400;

struct On {
    month: u8,
    day: i64,
    sort: BrowseSort,
}

fn on(day: i64) -> On {
    On { month: 3, day, sort: BrowseSort::Added }
}

fn today() -> i64 {
    now_secs().div_euclid(DAY)
}

fn odd_day() -> i64 {
    today() | 1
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
        state
            .db
            .execute(
                "UPDATE shows SET metadata = json(?1) WHERE id = ?2",
                [meta.to_string(), id],
            )
            .unwrap();
    }
}

fn drafts(state: &SharedState, user: &str, on: &On) -> (Vec<Draft>, Vec<Draft>) {
    let catalog = state.home.catalog.get(state, &state.db);
    let reader = Viewer::read(state, &state.db, &catalog, user, now_secs());
    let ctx = Context {
        month: on.month,
        weekday: Weekday::Saturday,
        part_of_day: PartOfDay::Afternoon,
        in_progress: Vec::new(),
    };
    let board = Board::new(state, &state.db, "en", &catalog, &reader, &ctx);
    (board.bands(Browse::Movies, on.sort, on.day), board.bands(Browse::Shows, on.sort, on.day))
}

fn all_start_with(draft: &Draft, prefix: char) -> bool {
    !draft.ids.is_empty() && draft.ids.iter().all(|id| id.starts_with(prefix))
}

fn decade_films(state: &SharedState) {
    for (decade, year) in [("a", 1985), ("b", 1995), ("c", 2005), ("d", 2015)] {
        for n in 0..7 {
            let id = format!("{decade}{n}");
            seed(state, Film { year, director: &format!("Director {decade}"), ..film(&id, &[COMEDY]) });
        }
    }
}

#[test]
fn on_an_odd_day_each_page_leads_with_a_title_of_its_own_kind() {
    let state = test_support::test_state();
    seed_many(&state, "f", 6, &[COMEDY]);
    series(&state, 3);
    let user = viewer(&state, "ada");

    let (films, shows) = drafts(&state, &user, &on(odd_day()));

    let (films, shows) = (&films[0], &shows[0]);
    assert_eq!(films.layout, Layout::Spotlight);
    assert_eq!(shows.layout, Layout::Spotlight);
    assert!(all_start_with(films, 'f'), "{:?}", films.ids);
    assert!(all_start_with(shows, 's'), "{:?}", shows.ids);
}

#[test]
fn the_titles_a_page_leads_with_turn_from_one_day_to_the_next() {
    let state = test_support::test_state();
    seed_many(&state, "f", 9, &[COMEDY]);
    let user = viewer(&state, "ada");

    let (first, _) = drafts(&state, &user, &on(odd_day()));
    let (next, _) = drafts(&state, &user, &on(odd_day() + 2));

    assert_ne!(first[0].ids[0], next[0].ids[0]);
}

#[test]
fn every_title_section_holds_titles_no_other_one_holds() {
    let state = test_support::test_state();
    seed_many(&state, "f", 24, &[COMEDY]);
    let user = viewer(&state, "ada");

    let (films, _) = drafts(&state, &user, &on(odd_day()));

    let titles: Vec<&Draft> = films.iter().filter(|d| d.layout == Layout::Spotlight).collect();
    let held: Vec<&String> = titles.iter().flat_map(|d| &d.ids).collect();
    assert_eq!(titles.len(), 4);
    assert_eq!(held.iter().collect::<HashSet<_>>().len(), held.len());
}

#[test]
fn on_an_even_day_a_page_leads_with_the_season_when_it_holds_enough_of_its_kind() {
    let state = test_support::test_state();
    for n in 0..7 {
        let id = format!("f{n}");
        seed(&state, Film { overview: "A family saves Christmas with Santa Claus.", ..film(&id, &[FAMILY, COMEDY]) });
    }
    seed_many(&state, "family", 8, &[FAMILY, COMEDY]);
    series(&state, 2);
    state.search.reindex_from_db(&state.db).unwrap();
    let user = viewer(&state, "noel");

    let (films, shows) = drafts(&state, &user, &On { month: 12, ..on(odd_day() + 1) });

    assert_eq!((films[0].id.as_str(), films[0].layout), ("themed:christmas", Layout::Collection));
    assert!(films[0].reason.is_some());
    assert!(films[0].claim.is_none());
    assert_eq!(shows[0].layout, Layout::Spotlight);
    assert!(all_start_with(&shows[0], 's'), "{:?}", shows[0].ids);
}

#[test]
fn sorted_by_release_date_a_page_lays_a_decade_before_any_other_row() {
    let state = test_support::test_state();
    decade_films(&state);
    let user = viewer(&state, "ada");

    let (films, _) = drafts(&state, &user, &On { sort: BrowseSort::Release, ..on(odd_day()) });

    let strip = films.iter().find(|d| d.layout == Layout::Wide).expect("a row");
    assert!(strip.id.starts_with("decade:"), "{}", strip.id);
    assert!(strip.title.starts_with("The ") && strip.title.ends_with("0s"), "{}", strip.title);
}

#[test]
fn a_decade_most_of_the_page_falls_in_is_no_row() {
    let state = test_support::test_state();
    seed_many(&state, "f", 12, &[COMEDY]);
    let user = viewer(&state, "ada");

    let (films, _) = drafts(&state, &user, &On { sort: BrowseSort::Release, ..on(odd_day()) });

    assert!(films.iter().all(|d| !d.id.starts_with("decade:")));
}

#[test]
fn the_row_of_what_waited_longest_holds_only_titles_added_long_ago() {
    let state = test_support::test_state();
    seed_many(&state, "old", 6, &[COMEDY]);
    for n in 0..4 {
        seed(&state, Film { days_old: 3, ..film(&format!("new{n}"), &[COMEDY]) });
    }
    let user = viewer(&state, "ada");

    let (films, _) = drafts(&state, &user, &on(odd_day()));

    let unwatched = films.iter().find(|d| d.id == "unwatched").expect("the row");
    assert_eq!(unwatched.layout, Layout::Wide);
    assert!(unwatched.ids.iter().all(|id| id.starts_with("old")), "{:?}", unwatched.ids);
}

#[test]
fn no_two_sections_of_one_shape_follow_each_other_while_another_is_left() {
    let rail = |id: &str| Draft::rail(id, id.to_string(), vec![id.to_string()]);
    let titles = VecDeque::from([rail("t1").drawn(Layout::Spotlight), rail("t2").drawn(Layout::Spotlight)]);
    let strips = VecDeque::from([rail("s1"), rail("s2"), rail("s3")]);

    let laid = interleave([titles, VecDeque::new(), strips], TITLE_FIRST);

    let ids: Vec<&str> = laid.iter().map(|d| d.id.as_str()).collect();
    assert_eq!(ids, ["t1", "s1", "t2", "s2", "s3"]);
}

#[test]
fn a_page_with_nothing_of_its_kind_has_no_section() {
    let state = test_support::test_state();
    decade_films(&state);
    let user = viewer(&state, "ada");
    let ask = |browse| BandAsk { user_id: &user, locale: "en", browse, sort: BrowseSort::Added, day: odd_day() };

    let films = bands(&state, &state.db, ask(Browse::Movies));
    let shows = bands(&state, &state.db, ask(Browse::Shows));

    let items: Vec<&SectionItem> = films.iter().flat_map(|s| &s.items).collect();
    assert!(films.len() > 1, "{:?}", films.as_slice());
    assert!(items.iter().all(|item| matches!(item, SectionItem::Movie { .. })));
    assert!(shows.is_empty());
}

#[test]
fn a_page_turns_to_the_next_kind_that_is_left_and_repeats_one_only_when_it_is_alone() {
    let row = || VecDeque::from([Draft::rail("row", "Row".into(), Vec::new())]);
    let none = VecDeque::new;

    assert_eq!(next_shape(&[none(), row(), row()], 0, None), 1);
    assert_eq!(next_shape(&[none(), row(), row()], 1, Some(1)), 2);
    assert_eq!(next_shape(&[row(), none(), none()], 2, Some(0)), 0);
}
