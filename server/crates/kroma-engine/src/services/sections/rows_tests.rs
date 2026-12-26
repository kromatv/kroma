use time::Weekday;

use super::board::{Draft, FETCH};
use super::context::PartOfDay;
use super::fixtures::{finished, plain, plenty, Page, DAY, NOW};
use crate::db::{Engagement, TitleFacts};
use crate::services::reco::catalog::test_support::film;
use crate::services::reco::catalog::Feature;
use crate::services::reco::genre::{COMEDY, HORROR};
use crate::test_support;

fn ids(draft: Option<Draft>) -> Vec<String> {
    draft.map(|draft| draft.ids).unwrap_or_default()
}

fn note(page: &Page, id: &str) -> Option<String> {
    page.board().why(page.catalog.get(id).unwrap())
}

#[test]
fn a_title_says_the_first_reason_there_is_to_offer_it() {
    let titles = vec![
        TitleFacts {
            rating: Some(9.0),
            added_at: NOW,
            ..plain("saved")
        },
        TitleFacts {
            added_at: NOW - 14 * DAY + 1,
            ..plain("new")
        },
        TitleFacts {
            added_at: NOW - 14 * DAY,
            ..plain("two weeks old")
        },
        TitleFacts {
            rating: Some(9.0),
            ..plain("trending")
        },
        plain("barely trending"),
        TitleFacts {
            rating: Some(7.8),
            ..plain("acclaimed")
        },
        TitleFacts {
            rating: Some(7.7),
            ..plain("liked well enough")
        },
        plain("unrated"),
    ];
    let mut page = Page::of(titles);
    page.viewer.taste.saved.insert("saved".into());
    page.viewer.social = [("trending".into(), 0.5), ("barely trending".into(), 0.49)].into();

    let said = |id: &str| note(&page, id);

    assert_eq!(said("saved").as_deref(), Some("On your list"));
    assert_eq!(said("new").as_deref(), Some("New"));
    assert_eq!(said("trending").as_deref(), Some("Trending"));
    assert_eq!(said("acclaimed").as_deref(), Some("Acclaimed"));
    for quiet in [
        "two weeks old",
        "barely trending",
        "liked well enough",
        "unrated",
    ] {
        assert_eq!(said(quiet), None, "{quiet}");
    }
}

#[test]
fn a_title_names_the_person_or_the_genre_it_shares_with_what_the_viewer_finished() {
    let giallo = |id: &str| TitleFacts {
        genre_names: vec!["Giallo".into()],
        ..film(id, &[], &[], "")
    };
    let said = |shared: &dyn Fn(&str) -> TitleFacts| {
        let page = Page::after(vec![shared("seen"), shared("next")], [("seen", finished())]);
        note(&page, "next").unwrap_or_default()
    };

    assert_eq!(
        said(&|id| film(id, &[], &["Ada"], "")),
        "For you · with Ada"
    );
    assert_eq!(said(&|id| film(id, &[], &[], "Bo")), "For you · from Bo");
    assert_eq!(said(&giallo), "For you · giallo");
    let page = Page::of(vec![plain("next")]);
    let next = page.catalog.get("next").unwrap();
    assert_eq!(page.board().for_its(next, &Feature::Decade(2010)), None);
}

#[test]
fn a_page_shows_first_the_titles_with_both_a_still_and_a_synopsis_and_all_of_them_when_none_has() {
    let bare = |id: &str| TitleFacts {
        has_backdrop: false,
        ..plain(id)
    };
    let silent = |id: &str| TitleFacts {
        has_overview: false,
        ..plain(id)
    };

    let some = Page::of(vec![plain("whole"), bare("bare"), silent("silent")]);
    let none = Page::of(vec![bare("bare"), silent("silent")]);

    assert_eq!(some.board().presentable_among(|_| true).len(), 1);
    assert_eq!(none.board().presentable_among(|_| true).len(), 2);
}

#[test]
fn a_page_opens_on_the_newest_title_until_it_is_forty_five_days_old() {
    let opens_on = |added_at: i64| {
        let mut titles: Vec<TitleFacts> = plenty("m", 12)
            .into_iter()
            .map(|title| TitleFacts {
                rating: Some(9.0),
                ..title
            })
            .collect();
        titles.push(TitleFacts {
            added_at,
            rating: Some(0.1),
            ..plain("late")
        });
        ids(Page::of(titles).board().hero())
    };

    assert!(opens_on(NOW - 45 * DAY).contains(&"late".to_string()));
    assert!(!opens_on(NOW - 45 * DAY - 1).contains(&"late".to_string()));
}

#[test]
fn a_page_opens_on_one_title_for_every_six_it_holds_never_none_and_never_more_than_five() {
    for (held, shown) in [(3, 1), (12, 2), (60, 5)] {
        let hero = Page::of(plenty("m", held)).board().hero().unwrap();
        assert_eq!((hero.cap, hero.min), (shown, 1), "{held} titles");
    }
    assert!(Page::of(Vec::new()).board().hero().is_none());
}

#[test]
fn one_title_gets_the_width_of_the_page_once_there_are_twenty_four() {
    let spotlight = |held: usize| Page::of(plenty("m", held)).board().spotlight();

    assert!(spotlight(23).is_none());
    let draft = spotlight(24).unwrap();
    assert_eq!(
        (draft.id.as_str(), draft.cap, draft.ids.len()),
        ("spotlight", 1, 20)
    );
}

fn seeded(titles: Vec<TitleFacts>, liked: f32) -> Page {
    let mut page = Page::after(titles, [("seed", finished())]);
    page.viewer.taste.liked = vec![("seed".into(), liked)];
    test_support::seed_library(&page.state, "lib-movies", "movies");
    test_support::seed_movie(&page.state, "seed");
    page
}

#[test]
fn a_row_says_because_you_watched_from_a_title_the_viewer_clearly_liked() {
    let rows = |liked: f32| {
        seeded(vec![plain("seed"), plain("kin")], liked)
            .board()
            .because()
    };

    assert!(rows(0.69).is_empty());
    let row = rows(0.7).remove(0);
    assert_eq!(
        (row.id.as_str(), row.ids),
        ("because:seed", vec!["kin".to_string()])
    );
}

#[test]
fn what_resembles_a_title_shares_a_genre_with_it_unless_it_has_none() {
    let with = |id: &str, genres: &[u32]| film(id, genres, &["Ada"], "Bo");
    let of_a_genre = vec![
        with("seed", &[COMEDY]),
        with("same", &[COMEDY]),
        with("other", &[HORROR]),
    ];
    let of_none = vec![with("seed", &[]), with("other", &[HORROR])];

    assert_eq!(seeded(of_a_genre, 1.0).board().because()[0].ids, ["same"]);
    assert_eq!(seeded(of_none, 1.0).board().because()[0].ids, ["other"]);
}

#[test]
fn what_resembles_a_title_most_leads_and_a_close_call_goes_to_the_better_fit() {
    let kin = |id: &str, cast: &[&str], rating: f32| TitleFacts {
        rating: Some(rating),
        ..film(id, &[COMEDY], cast, "")
    };
    let titles = vec![
        kin("seed", &["Ada", "Bo"], 5.0),
        kin("twin", &["Ada", "Bo"], 1.0),
        kin("cousin", &["Ada", "Cy"], 1.0),
        kin("loved cousin", &["Ada", "Di"], 9.0),
        kin("stranger", &["Ed", "Flo"], 10.0),
    ];

    let row = seeded(titles, 1.0).board().because().remove(0);

    assert_eq!(row.ids, ["twin", "loved cousin", "cousin", "stranger"]);
}

#[test]
fn a_weeknight_offers_films_of_forty_to_a_hundred_minutes() {
    let lasting = |id: &str, ms: i64| TitleFacts {
        runtime_ms: Some(ms),
        ..plain(id)
    };
    let mut page = Page::of(vec![
        lasting("a short", 40 * 60_000 - 1),
        lasting("forty", 40 * 60_000),
        lasting("hundred", 100 * 60_000),
        lasting("long", 100 * 60_000 + 1),
        TitleFacts {
            show: true,
            ..lasting("show", 60 * 60_000)
        },
        plain("unknown"),
    ]);

    let row = page.board().quick().unwrap();
    assert_eq!(
        (row.ids, row.min),
        (vec!["forty".to_string(), "hundred".to_string()], 6)
    );

    page.ctx.weekday = Weekday::Saturday;
    assert!(page.board().quick().is_none());
    page.ctx.weekday = Weekday::Wednesday;
    page.ctx.part_of_day = PartOfDay::Morning;
    assert!(page.board().quick().is_none());
}

#[test]
fn the_acclaimed_are_the_titles_rated_seven_point_eight_and_more() {
    let rated = |id: &str, rating: f32| TitleFacts {
        rating: Some(rating),
        ..plain(id)
    };

    let row = Page::of(vec![
        rated("high", 7.8),
        rated("low", 7.7),
        plain("unrated"),
    ])
    .board()
    .acclaimed();

    let row = row.unwrap();
    assert_eq!((row.ids, row.min), (vec!["high".to_string()], 6));
}

#[test]
fn a_row_holds_more_than_it_shows_and_never_more_than_it_may() {
    let page = Page::of(plenty("m", FETCH + 1));

    assert_eq!(page.board().top_picks().unwrap().ids.len(), FETCH);
}

#[test]
fn a_title_left_in_flight_or_seen_is_not_ranked() {
    let started = Engagement {
        started: 1,
        furthest: 0.3,
        last_at: NOW,
        ..Engagement::default()
    };
    let mut page = Page::after(plenty("m", 4), [("m00", finished()), ("m01", started)]);
    page.ctx.in_progress = vec!["m02".into()];

    let ranked: Vec<&str> = page
        .board()
        .ranked
        .iter()
        .map(|s| s.title.facts.id.as_str())
        .collect();

    assert_eq!(ranked, ["m03"]);
}
