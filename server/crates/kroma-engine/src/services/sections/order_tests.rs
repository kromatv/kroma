use super::board::Draft;
use super::fixtures::{film, finish, plenty, seed, seed_many, viewer, Film, Page, DAY, NOW};
use super::{build_home, past_home, Browse, BrowseSort};
use crate::db::TitleFacts;
use crate::model::Section;
use crate::services::reco::genre::COMEDY;
use crate::services::reco::order::{Found, RowOrder, LEADS};
use crate::services::reco::Lessons;
use crate::state::SharedState;
use crate::test_support;

fn follow_what_held(state: &SharedState, kind: &str) {
    let found = Found {
        viewer: "somebody".into(),
        rows: vec![(kind.to_string(), true), ("because".to_string(), false)],
    };
    let lessons = Lessons {
        rows: Some(RowOrder::learn(&vec![found; 60], 8.0).into()),
        ..Lessons::default()
    };
    state.home.learnt.keep(&state.db, (lessons, 1)).unwrap();
}

fn ids(sections: &[Section]) -> Vec<String> {
    sections.iter().map(|section| section.id.clone()).collect()
}

#[test]
fn a_home_lays_the_rows_it_opens_on_first_then_the_kind_that_held_the_most() {
    let state = test_support::test_state();
    seed_many(&state, "m", 60, &[COMEDY]);
    seed(
        &state,
        Film {
            days_old: 400,
            ..film("old", &[COMEDY])
        },
    );
    let user = viewer(&state, "ann");
    finish(&state, &user, "old");
    let before = ids(&build_home(&state, &state.db, "en", &user));

    follow_what_held(&state, "recent");
    let after = ids(&build_home(&state, &state.db, "en", &user));

    let leads = before
        .iter()
        .filter(|id| LEADS.contains(&id.as_str()))
        .count();
    assert_ne!(before[leads], "recent");
    assert_eq!(after[..leads], before[..leads]);
    assert_eq!(after[leads], "recent");
    let sorted = |mut ids: Vec<String>| {
        ids.sort();
        ids
    };
    assert_eq!(sorted(after), sorted(before));
}

fn films_of_two_decades() -> Vec<TitleFacts> {
    let mut titles = plenty("a", 12);
    for (n, title) in titles.iter_mut().enumerate() {
        title.year = Some(if n % 2 == 0 { 1985 } else { 1995 });
        title.rating = Some(9.0);
        title.added_at = NOW - 300 * DAY;
    }
    titles
}

#[test]
fn a_page_of_films_leads_with_what_its_order_gives_a_sense_to_then_what_held_the_most() {
    let page = Page::of(films_of_two_decades());
    let kinds = |page: &Page| -> Vec<String> {
        let strips: Vec<Draft> = page.board().strips(Browse::Movies, BrowseSort::Added);
        let ids = strips.into_iter().map(|draft| draft.id);
        ids.filter(|id| !id.starts_with("genre")).collect()
    };
    let before = kinds(&page);

    follow_what_held(&page.state, "acclaimed");

    assert_eq!(
        before,
        ["unwatched", "decade:1980", "acclaimed", "decade:1990"]
    );
    assert_eq!(
        kinds(&page),
        ["unwatched", "acclaimed", "decade:1980", "decade:1990"]
    );
}

#[test]
fn a_past_home_lists_the_newest_of_that_day_and_nothing_that_came_later() {
    let mut titles = plenty("a", 60);
    for (n, title) in titles.iter_mut().enumerate() {
        title.added_at = NOW + (n as i64 - 56) * DAY;
    }
    titles[0].show = true;
    let page = Page::of(titles);
    for title in &page.catalog.titles {
        test_support::seed_movie(&page.state, &title.facts.id);
    }

    let rows = past_home(&page.state, &page.catalog, &page.viewer);

    let recent = rows
        .iter()
        .find(|(kind, _)| kind == "recent")
        .expect("a recent row");
    assert_eq!(
        recent.1,
        ["a56", "a55", "a54", "a53", "a52", "a51", "a50", "a49"]
    );
    assert!(rows.iter().all(|(kind, _)| !LEADS.contains(&kind.as_str())));
    let late = ["a57", "a58", "a59"];
    assert!(rows
        .iter()
        .all(|(_, head)| head.iter().all(|id| !late.contains(&id.as_str()))));
}
