use serde_json::{Value, json};

use super::english::english;
use super::release::{MovieDates, movie_dates};
use super::wire::DetailResp;
use super::*;
use crate::testing::{FakeTmdb, reader};
use crate::tmdb::IMG;

fn answer(body: Value) -> DetailResp {
    serde_json::from_value(body).unwrap()
}

fn read(kind: RequestKind, body: Value) -> DiscoverRawDetail {
    answer(body).read(kind, 603).unwrap()
}

fn film(body: Value) -> DiscoverRawDetail {
    read(RequestKind::Movie, body)
}

fn show(body: Value) -> DiscoverRawDetail {
    read(RequestKind::Show, body)
}

#[test]
fn a_film_is_read_with_its_facts() {
    let detail = film(json!({
        "title": "Dune", "original_title": "Dune: Part One", "overview": "Sand.", "tagline": "Fear.",
        "poster_path": "/p.jpg", "backdrop_path": "/b.jpg", "release_date": "2021-09-15",
        "vote_average": 7.8, "runtime": 155, "imdb_id": "tt1160419", "status": "Released",
        "genres": [{ "id": 878, "name": "Science Fiction" }],
        "original_language": "en", "origin_country": ["US", "CA"]
    }));

    assert_eq!((detail.kind, detail.tmdb_id), (RequestKind::Movie, 603));
    assert_eq!((detail.title.as_str(), detail.year), ("Dune", Some(2021)));
    assert_eq!(detail.original_title.as_deref(), Some("Dune: Part One"));
    assert_eq!(detail.overview.as_deref(), Some("Sand."));
    assert_eq!(detail.tagline.as_deref(), Some("Fear."));
    assert_eq!(detail.poster_url, Some(format!("{IMG}/w500/p.jpg")));
    assert_eq!(detail.backdrop_url, Some(format!("{IMG}/w1280/b.jpg")));
    assert_eq!((detail.rating, detail.runtime_min), (Some(7.8), Some(155)));
    assert_eq!(detail.imdb_id.as_deref(), Some("tt1160419"));
    assert_eq!(detail.status.as_deref(), Some("Released"));
    assert_eq!(
        (detail.genres, detail.tmdb_genre_ids),
        (vec!["Science Fiction".into()], vec![878])
    );
    assert_eq!(detail.original_language.as_deref(), Some("en"));
    assert_eq!(detail.origin_country.as_deref(), Some("US"));
}

#[test]
fn what_tmdb_leaves_empty_is_left_out() {
    let detail = film(json!({
        "title": "Dune", "original_title": "Dune", "overview": "", "tagline": "", "vote_average": 0.0,
        "runtime": 0, "imdb_id": "", "status": "", "original_language": "",
        "next_episode_to_air": { "air_date": "", "season_number": 1, "episode_number": 1 }
    }));

    let texts = [
        detail.original_title,
        detail.overview,
        detail.tagline,
        detail.imdb_id,
    ];
    assert_eq!(texts, [None, None, None, None]);
    assert_eq!([detail.status, detail.original_language], [None, None]);
    assert_eq!(
        (detail.rating, detail.runtime_min, detail.next_air),
        (None, None, None)
    );
}

#[test]
fn a_short_film_nobody_liked_keeps_its_length_and_its_score() {
    let detail = film(json!({ "title": "Short", "vote_average": 0.5, "runtime": 1 }));

    assert_eq!((detail.rating, detail.runtime_min), (Some(0.5), Some(1)));
}

#[test]
fn an_answer_that_names_no_title_describes_none() {
    let nameless = answer(json!({ "overview": "Nothing." }));

    assert!(nameless.read(RequestKind::Movie, 1).is_none());
}

#[test]
fn a_show_is_read_under_its_own_names() {
    let detail = show(json!({
        "name": "Les Revenants", "original_name": "Les Revenants", "first_air_date": "2012-11-26",
        "external_ids": { "imdb_id": "tt2521668" },
        "networks": [{ "name": "Canal+" }], "production_companies": [{ "name": "Haut et Court" }],
        "release_date": null
    }));

    assert_eq!(
        (detail.title.as_str(), detail.year),
        ("Les Revenants", Some(2012))
    );
    assert_eq!(detail.original_title, None);
    assert_eq!(detail.imdb_id.as_deref(), Some("tt2521668"));
    assert_eq!(detail.studios, ["Canal+"]);
    assert_eq!(
        [detail.available_date, detail.home_date, detail.cinema_date],
        [None, None, None]
    );
}

#[test]
fn the_seasons_of_a_show_leave_its_specials_out() {
    let detail = show(json!({ "name": "Severance", "seasons": [
        { "season_number": 0, "name": "Specials" },
        { "season_number": 1, "name": "", "episode_count": 9, "air_date": "2022-02-18", "poster_path": "/s1.jpg" },
        { "season_number": 2, "name": "Two", "air_date": "" },
        { "name": "Unnumbered" }
    ]}));

    let read: Vec<_> = detail
        .seasons
        .iter()
        .map(|s| {
            (
                s.season,
                s.name.as_deref(),
                s.episode_count,
                s.air_date.as_deref(),
            )
        })
        .collect();
    assert_eq!(
        read,
        [(1, None, 9, Some("2022-02-18")), (2, Some("Two"), 0, None)]
    );
    assert_eq!(
        detail.seasons[0].poster_url,
        Some(format!("{IMG}/w342/s1.jpg"))
    );
}

#[test]
fn the_next_episode_is_its_day_its_season_and_its_number() {
    let next =
        |stub: Value| show(json!({ "name": "Severance", "next_episode_to_air": stub })).next_air;

    let known = next(json!({ "air_date": "2026-01-17", "season_number": 2, "episode_number": 3 }));
    let unnumbered = next(json!({ "air_date": "2026-01-17" }));

    assert_eq!(known, Some(("2026-01-17".into(), 2, 3)));
    assert_eq!(unnumbered, Some(("2026-01-17".into(), 0, 0)));
}

#[test]
fn a_cast_is_in_billing_order_and_names_everybody() {
    let detail = film(json!({ "title": "Dune", "credits": { "cast": [
        { "name": "Second", "character": "B", "profile_path": "/b.jpg", "order": 1 },
        { "name": "Unbilled", "character": "" },
        { "name": "", "character": "Nobody", "order": 0 },
        { "name": "First", "character": "A", "profile_path": "", "order": 0 }
    ]}}));

    let cast: Vec<_> = detail
        .cast
        .iter()
        .map(|m| {
            (
                m.name.as_str(),
                m.character.as_deref(),
                m.profile_url.as_deref(),
            )
        })
        .collect();
    assert_eq!(
        cast,
        [
            ("First", Some("A"), None),
            (
                "Second",
                Some("B"),
                Some("https://image.tmdb.org/t/p/w342/b.jpg")
            ),
            ("Unbilled", None, None),
        ]
    );
}

#[test]
fn a_crew_is_its_authors_once_each_the_director_first() {
    let detail = film(json!({ "title": "Dune", "credits": { "crew": [
        { "name": "Eric", "job": "Writer" },
        { "name": "Joe", "job": "Editor" },
        { "name": "Denis", "job": "Screenplay" },
        { "name": "", "job": "Director" },
        { "name": "Denis", "job": "Director", "profile_path": "/d.jpg" }
    ]}}));

    let crew: Vec<_> = detail
        .crew
        .iter()
        .map(|m| (m.name.as_str(), m.job.as_str()))
        .collect();
    assert_eq!(crew, [("Denis", "Director"), ("Eric", "Writer")]);
    assert_eq!(
        detail.crew[0].profile_url,
        Some(format!("{IMG}/w342/d.jpg"))
    );
}

#[test]
fn the_people_who_created_a_show_come_after_its_directors() {
    let detail = show(json!({
        "name": "Severance",
        "created_by": [{ "name": "Dan", "profile_path": "/d.jpg" }, { "name": "" }],
        "credits": { "crew": [{ "name": "Mohamad", "job": "Writer" }, { "name": "Ben", "job": "Director" }] }
    }));

    let crew: Vec<_> = detail
        .crew
        .iter()
        .map(|m| (m.name.as_str(), m.job.as_str()))
        .collect();
    assert_eq!(
        crew,
        [
            ("Ben", "Director"),
            ("Dan", "Creator"),
            ("Mohamad", "Writer")
        ]
    );
    assert_eq!(
        detail.crew[1].profile_url,
        Some(format!("{IMG}/w342/d.jpg"))
    );
}

#[test]
fn a_recommendation_is_of_the_kind_of_its_title() {
    let recommended = json!({ "results": [
        { "id": 693134, "title": "Dune: Part Two", "poster_path": "/r.jpg", "release_date": "2024-02-27" },
        { "id": 7, "title": null }
    ]});
    let named = |kind| {
        read(
            kind,
            json!({ "title": "Dune", "recommendations": recommended }),
        )
        .similar
    };

    let films = named(RequestKind::Movie);

    assert_eq!(films.len(), 1);
    assert_eq!((films[0].tmdb_id, films[0].year), (693134, Some(2024)));
    assert_eq!(films[0].kind, RequestKind::Movie);
    assert_eq!(named(RequestKind::Show)[0].kind, RequestKind::Show);
}

#[test]
fn an_age_rating_is_read_from_the_block_of_its_kind() {
    let film = film(json!({ "title": "Dune", "release_dates": { "results": [
        { "iso_3166_1": "US", "release_dates": [{ "type": 3, "certification": "PG-13" }] }
    ]}}));
    let show = show(
        json!({ "name": "Severance", "content_ratings": { "results": [
            { "iso_3166_1": "US", "rating": "TV-MA" }
        ]}}),
    );

    assert_eq!(
        serde_json::to_value(film.ratings).unwrap(),
        json!({ "US": "PG-13" })
    );
    assert_eq!(
        serde_json::to_value(show.ratings).unwrap(),
        json!({ "US": "TV-MA" })
    );
}

#[test]
fn a_detail_asks_for_the_blocks_of_its_kind_in_the_asked_language() {
    let tmdb = FakeTmdb::start(|_| (200, json!({ "title": "Dune", "name": "Dune" })));

    reader("fr-FR")
        .detail(RequestKind::Movie, 438631)
        .unwrap()
        .unwrap();
    reader("fr-FR")
        .detail(RequestKind::Show, 90228)
        .unwrap()
        .unwrap();

    let [movie, tv] = &tmdb.requests()[..] else {
        panic!("two requests: {:?}", tmdb.requests());
    };
    assert!(
        movie.starts_with("/movie/438631?") && movie.contains("release_dates"),
        "{movie}"
    );
    assert!(
        tv.starts_with("/tv/90228?") && tv.contains("content_ratings"),
        "{tv}"
    );
    assert!(movie.contains("language=fr-FR"), "{movie}");
}

#[test]
fn movie_available_date_prefers_digital_then_theatrical() {
    let raw = r#"{
        "release_dates": { "results": [
            { "iso_3166_1": "FR", "release_dates": [
                { "type": 3, "release_date": "2024-02-28T00:00:00.000Z" }
            ]},
            { "iso_3166_1": "US", "release_dates": [
                { "type": 3, "release_date": "2024-03-01T00:00:00.000Z" },
                { "type": 4, "release_date": "2024-04-16T00:00:00.000Z" }
            ]}
        ]}
    }"#;
    let d: DetailResp = serde_json::from_str(raw).unwrap();
    let dates = movie_dates(d.release_dates.as_ref(), Some("2024-03-01"));
    // US digital (type 4) wins over US/FR theatrical, truncated to a date.
    assert_eq!(dates.available.as_deref(), Some("2024-04-16"));
    assert_eq!(dates.home.as_deref(), Some("2024-04-16"));
    assert_eq!(dates.cinema.as_deref(), Some("2024-03-01"));
    // No typed windows: fall back to the basic release_date.
    assert_eq!(
        movie_dates(None, Some("2025-01-09")),
        MovieDates {
            available: Some("2025-01-09".into()),
            home: None,
            cinema: Some("2025-01-09".into()),
        }
    );
}

#[test]
fn a_film_only_in_cinemas_has_no_home_date() {
    let raw = r#"{
        "release_dates": { "results": [
            { "iso_3166_1": "US", "release_dates": [
                { "type": 3, "release_date": "2026-03-01T00:00:00.000Z" }
            ]}
        ]}
    }"#;

    let d: DetailResp = serde_json::from_str(raw).unwrap();
    let dates = movie_dates(d.release_dates.as_ref(), Some("2026-03-01"));

    assert_eq!(dates.home, None);
    assert_eq!(dates.cinema.as_deref(), Some("2026-03-01"));
}

#[test]
fn a_text_the_asked_language_lacks_is_read_in_american_english_first() {
    let raw = r#"{ "translations": { "translations": [
        { "iso_639_1": "en", "iso_3166_1": "GB", "data": { "overview": "Colour." } },
        { "iso_639_1": "fr", "iso_3166_1": "FR", "data": { "overview": "Couleur." } },
        { "iso_639_1": "en", "iso_3166_1": "US", "data": { "overview": "Color.", "tagline": "" } }
    ]}}"#;

    let d: DetailResp = serde_json::from_str(raw).unwrap();
    let texts = english(d.translations);

    assert_eq!(texts.overview.as_deref(), Some("Color."));
    assert_eq!(texts.tagline, None);
}

#[test]
fn a_title_with_no_american_text_reads_another_english_one() {
    let raw = r#"{ "translations": { "translations": [
        { "iso_639_1": "en", "iso_3166_1": "GB", "data": { "tagline": "Mind the gap." } }
    ]}}"#;

    let d: DetailResp = serde_json::from_str(raw).unwrap();

    assert_eq!(
        english(d.translations).tagline.as_deref(),
        Some("Mind the gap.")
    );
}
