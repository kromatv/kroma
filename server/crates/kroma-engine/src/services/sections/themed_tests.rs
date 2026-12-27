use serde_json::json;
use time::Weekday;

use super::fixtures::{film as story, plain, seed, viewer, Film, Page};
use super::generate::GenSection;
use crate::db::translations::{self, TransData};
use crate::db::{self, TitleFacts};
use crate::point::Point;
use crate::services::reco::catalog::test_support::film;
use crate::services::reco::genre::{ACTION, FAMILY, HORROR};
use crate::test_support::test_state_with_embedder;

const FLOOR: f32 = 0.5;

fn all_of(genre: u32, prefix: &str, count: usize) -> Vec<TitleFacts> {
    (0..count)
        .map(|n| film(&format!("{prefix}{n:02}"), &[genre], &[], ""))
        .collect()
}

fn themes(page: &Page) -> Vec<String> {
    page.board()
        .themes()
        .into_iter()
        .map(|row| row.id)
        .collect()
}

/// Has an embedder answer `page`, for which each title of `near` resembles
/// every phrase as much as it says.
fn embedded(page: &mut Page, near: &[(&str, f32)]) {
    page.state = test_state_with_embedder(Point::stub("embedder", |method, _| match method {
        "meta" => Some(json!({ "dim": 2, "relevance_floor": FLOOR })),
        _ => Some(json!([1.0, 0.0])),
    }));
    for (id, cosine) in near {
        db::set_item_vector(&page.state.db, id, &[*cosine, 0.0]).unwrap();
    }
    page.state.vectors.refresh_if_stale(&page.state.db).unwrap();
}

#[test]
fn a_theme_has_a_row_from_six_titles_on() {
    let october = |count: usize| {
        let mut page = Page::of(all_of(HORROR, "scare", count));
        page.ctx.month = 10;
        themes(&page)
    };

    assert_eq!(october(5), Vec::<String>::new());
    assert_eq!(october(6), ["themed:halloween"]);
}

#[test]
fn a_mood_has_a_row_once_six_titles_resemble_it_as_much_as_the_embedder_asks() {
    let titles = || all_of(ACTION, "chase", 7);
    let near = [
        "chase00", "chase01", "chase02", "chase03", "chase04", "chase05",
    ]
    .map(|id| (id, FLOOR));
    let mut enough = Page::of(titles());
    let mut too_few = Page::of(titles());
    embedded(&mut enough, &near);
    embedded(&mut too_few, &near[1..]);

    let rows = enough.board().themes();

    assert_eq!(rows.len(), 1);
    assert_eq!(
        (rows[0].id.as_str(), rows[0].ids.len()),
        ("themed:action", 6)
    );
    assert_eq!(themes(&too_few), Vec::<String>::new());
    assert_eq!(themes(&Page::of(titles())), Vec::<String>::new());
}

#[test]
fn the_theme_in_season_leads_a_theme_that_suits_the_viewer_more() {
    let rated = |rating: f32| {
        move |title| TitleFacts {
            rating: Some(rating),
            votes: Some(9_000),
            ..title
        }
    };
    let mut titles: Vec<TitleFacts> = all_of(HORROR, "scare", 6)
        .into_iter()
        .map(rated(2.0))
        .collect();
    titles.extend(all_of(FAMILY, "hug", 6).into_iter().map(rated(9.0)));
    let mut page = Page::of(titles);
    page.ctx.month = 10;
    page.ctx.weekday = Weekday::Saturday;

    assert_eq!(themes(&page), ["themed:halloween", "themed:family"]);
}

#[test]
fn a_title_that_names_the_theme_comes_before_those_that_only_tell_of_it() {
    let told = ["a", "b", "c", "d", "e", "f"];
    let titles = told.into_iter().chain(["santa claus"]);
    let mut page = Page::of(titles.map(plain).collect());
    page.ctx.month = 12;
    for id in told {
        seed(
            &page.state,
            Film {
                overview: "A family saves Christmas.",
                ..story(id, &[])
            },
        );
    }
    seed(&page.state, story("santa claus", &[]));
    page.state.search.reindex_from_db(&page.state.db).unwrap();

    let rows = page.board().themes();

    assert_eq!(rows[0].id, "themed:christmas");
    assert_eq!(
        (rows[0].ids[0].as_str(), rows[0].ids.len()),
        ("santa claus", 7)
    );
}

fn named(page: &mut Page, rows: &serde_json::Value) {
    let rows: Vec<GenSection> = serde_json::from_value(rows.clone()).unwrap();
    let json = serde_json::to_string(&rows).unwrap();
    page.viewer.user_id = viewer(&page.state, "ada");
    db::set_user_taste(&page.state.db, &page.viewer.user_id, None, &json).unwrap();
}

fn of_genre(page: &Page, id: &str, genre: &str) {
    let english = TransData {
        genres: vec![genre.into()],
        ..TransData::default()
    };
    translations::put(
        &page.state.db,
        "item",
        id,
        "en",
        translations::TMDB,
        &english,
    )
    .unwrap();
}

#[test]
fn a_row_a_model_named_holds_the_titles_of_its_genre_that_come_near_enough_nearest_first() {
    let near = [
        ("seen", 1.0),
        ("comedy", 1.0),
        ("close", 0.6),
        ("closest", 0.9),
        ("just", FLOOR),
        ("far", 0.49),
    ];
    let mut page = Page::of(
        ["comedy", "close", "closest", "just", "far"]
            .map(plain)
            .into(),
    );
    embedded(&mut page, &near);
    for (id, _) in near {
        of_genre(&page, id, if id == "comedy" { "Comedy" } else { "Horror" });
    }
    let row = |key: &str, reason: &str, form: &str| json!({ "key": key, "title": "Dread", "query": "slow dread", "reason": reason, "genres": ["Horror"], "form": form });
    named(
        &mut page,
        &json!([
            row("one", "You like dread", "movies"),
            row("two", "", "shows"),
            row("three", "", "both")
        ]),
    );

    let rows = page.board().authored();

    assert_eq!([&rows[0].id, &rows[1].id], ["ai:one", "ai:two"]);
    assert_eq!(rows.len(), 2);
    assert_eq!(
        (rows[0].title.as_str(), &rows[0].reason),
        ("Dread", &Some("You like dread".into()))
    );
    assert_eq!(rows[0].ids, ["closest", "close", "just"]);
    assert!(rows[1].ids.is_empty() && rows[1].reason.is_none());
}

#[test]
fn a_row_a_model_named_is_looked_for_among_the_seventy_two_nearest_titles() {
    let ids: Vec<String> = (0..73).map(|n| format!("m{n:02}")).collect();
    let near: Vec<(&str, f32)> = ids
        .iter()
        .enumerate()
        .map(|(n, id)| (id.as_str(), 1.0 - n as f32 / 200.0))
        .collect();
    let mut page = Page::of(ids.iter().map(|id| plain(id)).collect());
    embedded(&mut page, &near);
    of_genre(&page, "m71", "Horror");
    of_genre(&page, "m72", "Horror");
    named(
        &mut page,
        &json!([{ "key": "k", "title": "Dread", "query": "dread", "genres": ["Horror"] }]),
    );

    assert_eq!(page.board().authored()[0].ids, ["m71"]);
}
