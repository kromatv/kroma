use super::*;
use crate::db::Engagement;
use crate::services::reco::catalog::test_support::film;
use crate::services::reco::genre::{COMEDY, HORROR, SCIENCE_FICTION};
use crate::services::reco::order::{Found, RowOrder};
use crate::services::reco::Lessons;
use crate::services::sections::fixtures::{finished, viewer, Page, DAY, NOW};
use crate::services::sections::page::compose;
use crate::test_support::{seed_movie, seed_play, seed_show_episode, test_state};
use kroma_primitives::now_secs;

const FILMS_OF_A_GENRE: usize = 40;

fn saved() -> Engagement {
    Engagement {
        listed: true,
        last_at: NOW,
        ..Engagement::default()
    }
}

fn loved_last_year() -> Engagement {
    Engagement {
        last_at: NOW - 365 * DAY,
        plays: 3,
        ..finished()
    }
}

/// The page of somebody who watched enough for nearly every kind of row.
fn a_full_page() -> Page {
    let mut titles = Vec::new();
    for (prefix, genre) in [("h", HORROR), ("c", COMEDY), ("s", SCIENCE_FICTION)] {
        for n in 0..FILMS_OF_A_GENRE {
            let mut title = film(&format!("{prefix}{n:02}"), &[genre], &[], "Ada");
            title.runtime_ms = Some(5_000_000);
            title.rating = Some(8.5);
            title.votes = Some(9_000);
            titles.push(title);
        }
    }
    let history = [
        ("h00", finished()),
        ("h01", finished()),
        ("c00", finished()),
        ("s00", finished()),
        ("h02", saved()),
        ("c02", saved()),
        ("h03", loved_last_year()),
        ("h04", loved_last_year()),
        ("h05", loved_last_year()),
        ("h06", loved_last_year()),
        ("c03", loved_last_year()),
        ("c04", loved_last_year()),
        ("s03", loved_last_year()),
    ];
    let mut page = Page::after(titles, history);
    page.ctx.month = 10;
    for title in &page.catalog.titles {
        seed_movie(&page.state, &title.facts.id);
    }
    for n in 0..3 {
        seed_show_episode(&page.state, &format!("show{n}"), &format!("episode{n}"));
        seed_play(
            &page.state,
            &viewer(&page.state, &format!("kin{n}")),
            &format!("c1{n}"),
            now_secs(),
        );
    }
    page.viewer.household = 3;
    page
}

fn arranged(order: &[&str], hidden: &[&str]) -> ArrangedHome {
    let named = |kinds: &[&str]| kinds.iter().map(ToString::to_string).collect();
    ArrangedHome(Arrangement {
        order: named(order),
        hidden: named(hidden),
    })
}

fn laid(page: &Page, rows: &ArrangedHome) -> Vec<String> {
    let sections = compose(&page.board(), rows);
    sections.into_iter().map(|section| section.id).collect()
}

fn learn_that_it_held_the_most(page: &Page, kind: &str) {
    let found = Found {
        viewer: "somebody".into(),
        rows: vec![(kind.to_string(), true), ("because".to_string(), false)],
    };
    let lessons = Lessons {
        rows: Some(RowOrder::learn(&vec![found; 60], 8.0).into()),
        ..Lessons::default()
    };
    page.state
        .home
        .learnt
        .keep(&page.state.db, (lessons, 1))
        .unwrap();
}

#[test]
fn a_home_nobody_arranged_lays_the_rows_it_always_did() {
    let page = a_full_page();

    let rows = laid(&page, &ArrangedHome::default());

    assert_eq!(
        rows,
        [
            "hero",
            "for-you",
            "because:c00",
            "trending",
            "genre:27",
            "spotlight",
            "recent",
            "person:ada",
            "themed:halloween",
            "recent-shows",
            "genre:35",
            "my-list",
            "because:h00",
            "genre:878",
            "watch-again",
        ]
    );
}

#[test]
fn a_hidden_kind_leaves_every_row_of_it_out_and_the_others_where_they_were() {
    let page = a_full_page();

    let rows = laid(&page, &arranged(&[], &["genre", "spotlight"]));

    assert_eq!(
        rows,
        [
            "hero",
            "for-you",
            "because:c00",
            "trending",
            "recent",
            "person:ada",
            "themed:halloween",
            "recent-shows",
            "my-list",
            "because:h00",
            "watch-again",
        ]
    );
}

#[test]
fn the_rows_follow_the_order_of_the_admin_under_the_hero_and_the_rest_comes_after() {
    let page = a_full_page();

    let rows = laid(
        &page,
        &arranged(&["my-list", "genre", "recent"], &["themed"]),
    );

    assert_eq!(
        rows,
        [
            "hero",
            "my-list",
            "genre:27",
            "genre:35",
            "genre:878",
            "recent",
            "for-you",
            "because:c00",
            "trending",
            "spotlight",
            "person:ada",
            "recent-shows",
            "because:h00",
            "watch-again",
        ]
    );
}

#[test]
fn the_order_of_the_admin_stands_whatever_the_server_learnt() {
    let page = a_full_page();
    let ordered = arranged(&["my-list", "for-you"], &[]);
    let before = laid(&page, &ordered);

    learn_that_it_held_the_most(&page, "watch-again");

    assert_eq!(laid(&page, &ordered), before);
}

#[test]
fn hiding_a_row_leaves_the_others_in_the_order_the_server_learnt() {
    let page = a_full_page();
    learn_that_it_held_the_most(&page, "watch-again");

    let rows = laid(&page, &arranged(&[], &["trending"]));

    assert_eq!(rows[..3], ["hero", "for-you", "watch-again"]);
    assert!(!rows.contains(&"trending".to_string()));
}

#[test]
fn a_hidden_list_of_saved_titles_is_sent_bare_so_no_app_draws_its_own() {
    let page = a_full_page();

    let sections = compose(&page.board(), &arranged(&[], &["my-list"]));

    let bare: Vec<&str> = sections
        .iter()
        .filter(|section| section.items.is_empty())
        .map(|section| section.id.as_str())
        .collect();
    assert_eq!(bare, ["my-list"]);
    assert_eq!(
        sections.last().map(|last| last.id.as_str()),
        Some("my-list")
    );
}

#[test]
fn every_row_a_home_lays_under_its_hero_is_of_a_kind_the_admin_can_arrange() {
    let page = a_full_page();

    let rows = laid(&page, &ArrangedHome::default());

    let unknown: Vec<&String> = rows[1..]
        .iter()
        .filter(|id| !ROW_KINDS.contains(&kind_of(id)))
        .collect();
    assert_eq!(unknown, Vec::<&String>::new());
}

#[test]
fn a_server_nobody_arranged_hides_the_new_titles_only_when_its_owner_had_turned_them_off() {
    let (untouched, off) = (test_state(), test_state());
    off.settings
        .set_internal(&off.db, "showRecentHome", serde_json::json!(false))
        .unwrap();

    let read = [&untouched, &off].map(|state| ArrangedHome::read(&state.settings));

    assert_eq!(
        read,
        [
            arranged(&[], &[]),
            arranged(&[], &["recent", "recent-shows"])
        ]
    );
}

#[test]
fn an_arrangement_that_hides_nothing_shows_the_new_titles_an_older_switch_had_turned_off() {
    let state = test_state();
    state
        .settings
        .set_internal(&state.db, "showRecentHome", serde_json::json!(false))
        .unwrap();

    ArrangedHome::save(&state.settings, &state.db, &Arrangement::default());

    assert_eq!(ArrangedHome::read(&state.settings), ArrangedHome::default());
}

#[test]
fn an_arrangement_keeps_each_kind_there_is_once() {
    let state = test_state();
    let wanted = arranged(
        &["genre", "hero", "genre", "recent"],
        &["quick", "nonsense", "quick"],
    );

    ArrangedHome::save(&state.settings, &state.db, wanted.arrangement());

    assert_eq!(
        ArrangedHome::read(&state.settings),
        arranged(&["genre", "recent"], &["quick"])
    );
}

#[test]
fn a_stored_arrangement_that_does_not_read_arranges_nothing() {
    let state = test_state();
    state
        .settings
        .set_internal(&state.db, HOME_ROWS_KEY, serde_json::json!(["genre"]))
        .unwrap();

    assert_eq!(ArrangedHome::read(&state.settings), ArrangedHome::default());
}
