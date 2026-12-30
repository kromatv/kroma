use super::*;
use crate::art_beside::{BANNER, POSTER, STILL};
use crate::localize::overlay_section_items;
use crate::localize::test_support::*;
use crate::title_edits::Title;
use crate::translations::{self, TransData};

use kroma_domain::{CastMember, Kind, ListedEpisode, Season, SectionItem};

fn put_french(p: &Pool, kind: &str, id: &str, data: &TransData) {
    translations::put(p, kind, id, "fr", translations::TMDB, data).unwrap();
}

#[test]
fn overlay_shows_and_section_items() {
    let p = pool();
    put_french(&p, metadata_core::SHOW, "s1", &td("Serie FR", vec![]));
    put_french(&p, metadata_core::ITEM, "m1", &td("Film FR", vec![]));

    let mut shows = vec![show("s1")];
    overlay_shows(&p, &mut shows, "fr").unwrap();
    assert_eq!(
        shows[0].metadata.as_ref().unwrap().title.as_deref(),
        Some("Serie FR")
    );

    let mut section = vec![
        SectionItem::Movie {
            item: Box::new(item("m1", Kind::Movie)),
        },
        SectionItem::Show {
            show: Box::new(show("s1")),
        },
    ];
    overlay_section_items(&p, &mut section, "fr").unwrap();
    match &section[0] {
        SectionItem::Movie { item } => assert_eq!(
            item.metadata.as_ref().unwrap().title.as_deref(),
            Some("Film FR")
        ),
        _ => panic!("expected movie"),
    }
    match &section[1] {
        SectionItem::Show { show } => assert_eq!(
            show.metadata.as_ref().unwrap().title.as_deref(),
            Some("Serie FR")
        ),
        _ => panic!("expected show"),
    }
}

#[test]
fn overlay_show_detail_covers_show_episodes_and_season_cast() {
    let p = pool();
    put_french(&p, metadata_core::SHOW, "s1", &td("Serie FR", vec![]));
    put_french(&p, "episode_guide", "s1:1:2", &td("Listé FR", vec![]));
    put_french(&p, "episode", "e1", &td("Ep FR", vec![]));
    keep_beside(&p, &[(metadata_core::ITEM, "e1", STILL)]);
    put_french(
        &p,
        "season_cast",
        "s1:1",
        &TransData {
            characters: vec![Some("Perso Saison".into())],
            ..Default::default()
        },
    );

    let mut detail = ShowDetail {
        show: show("s1"),
        seasons: vec![Season {
            number: 1,
            episodes: vec![item("e1", Kind::Episode)],
            poster_url: None,
            cast: vec![CastMember {
                name: "A".into(),
                character: Some("orig".into()),
                ..CastMember::default()
            }],
            missing: vec![ListedEpisode {
                episode: 2,
                title: Some("Listed".into()),
                overview: Some("Original".into()),
                air_date: None,
                still_url: None,
            }],
            ..Season::default()
        }],
        banner_url: None,
    };
    overlay_show_detail(&p, &mut detail, "fr").unwrap();

    assert_eq!(
        detail.show.metadata.as_ref().unwrap().title.as_deref(),
        Some("Serie FR")
    );
    assert_eq!(
        detail.seasons[0].episodes[0]
            .metadata
            .as_ref()
            .unwrap()
            .title
            .as_deref(),
        Some("Ep FR")
    );
    assert_eq!(detail.seasons[0].episodes[0].title, "Ep FR");
    assert_eq!(
        detail.seasons[0].episodes[0]
            .metadata
            .as_ref()
            .unwrap()
            .backdrop_url
            .as_deref(),
        Some("/api/images/beside-e1-still.webp")
    );
    assert_eq!(
        detail.seasons[0].cast[0].character.as_deref(),
        Some("Perso Saison")
    );
    assert_eq!(
        detail.seasons[0].missing[0].title.as_deref(),
        Some("Listé FR")
    );
    assert_eq!(
        detail.seasons[0].missing[0].overview.as_deref(),
        Some("Original")
    );
}

#[test]
fn what_nobody_translated_keeps_the_words_it_was_stored_with() {
    let p = pool();
    put_french(&p, metadata_core::SHOW, "s1", &TransData::default());
    let mut detail = two_seasons();
    detail.seasons[0].cast = meta("Season").cast;
    detail.seasons[0].missing = vec![ListedEpisode {
        episode: 2,
        title: Some("Listed".into()),
        overview: None,
        air_date: None,
        still_url: None,
    }];

    overlay_show_detail(&p, &mut detail, "fr").unwrap();

    let season = &detail.seasons[0];
    assert_eq!(detail.show.title, "T");
    assert_eq!(season.cast[0].character.as_deref(), Some("Orig Char"));
    assert_eq!(season.missing[0].title.as_deref(), Some("Listed"));
}

#[test]
fn each_season_is_given_the_names_kept_for_it() {
    let p = pool();
    let mut detail = two_seasons();
    for season in &mut detail.seasons {
        season.cast = meta("Season").cast;
        season.missing = vec![ListedEpisode {
            episode: 1,
            title: Some("Listed".into()),
            overview: None,
            air_date: None,
            still_url: None,
        }];
    }
    put_french(&p, "episode_guide", "s1:2:1", &td("Deux", vec![]));
    for (id, name) in [("s1:1", "Un"), ("s1:2", "Deux")] {
        let characters = vec![Some(name.to_string())];
        put_french(&p, "season_cast", id, &td("", characters));
    }

    overlay_show_detail(&p, &mut detail, "fr").unwrap();

    let named = |at: usize| detail.seasons[at].cast[0].character.as_deref();
    let listed = |at: usize| detail.seasons[at].missing[0].title.as_deref();
    assert_eq!((named(0), named(1)), (Some("Un"), Some("Deux")));
    assert_eq!((listed(0), listed(1)), (Some("Listed"), Some("Deux")));
}

fn two_seasons() -> ShowDetail {
    ShowDetail {
        show: show("s1"),
        seasons: vec![
            Season {
                number: 1,
                ..Season::default()
            },
            Season {
                number: 2,
                ..Season::default()
            },
        ],
        banner_url: None,
    }
}

#[test]
fn a_season_wears_the_poster_kept_beside_its_folder() {
    let p = pool();
    keep_beside(&p, &[(SEASON, "s1:2", POSTER)]);
    let mut detail = two_seasons();

    overlay_show_detail(&p, &mut detail, "en").unwrap();

    assert_eq!(detail.seasons[0].poster_url, None);
    assert_eq!(
        detail.seasons[1].poster_url.as_deref(),
        Some("/api/images/beside-s1:2-poster.webp")
    );
}

#[test]
fn a_season_wears_its_own_banner_or_its_show_s() {
    let p = pool();
    keep_beside(
        &p,
        &[
            (metadata_core::SHOW, "s1", BANNER),
            (SEASON, "s1:2", BANNER),
        ],
    );
    let mut detail = two_seasons();

    overlay_show_detail(&p, &mut detail, "en").unwrap();

    let banner = |at: usize| detail.seasons[at].banner_url.as_deref();
    assert_eq!(banner(0), Some("/api/images/beside-s1-banner.webp"));
    assert_eq!(detail.banner_url.as_deref(), banner(0));
    assert_eq!(banner(1), Some("/api/images/beside-s1:2-banner.webp"));
    assert_eq!(detail.seasons[1].poster_url, None);
}

#[test]
fn a_season_wears_the_fetched_poster_unless_one_is_kept_beside_its_folder() {
    let p = pool();
    for id in ["s1:1", "s1:2"] {
        let fetched = TransData {
            poster_url: Some(format!("/api/images/fetched-{id}.webp")),
            ..Default::default()
        };
        translations::put(&p, SEASON, id, "en", translations::TMDB, &fetched).unwrap();
    }
    keep_beside(&p, &[(SEASON, "s1:2", POSTER)]);
    let mut detail = two_seasons();

    overlay_show_detail(&p, &mut detail, "fr").unwrap();

    assert_eq!(
        detail.seasons[0].poster_url.as_deref(),
        Some("/api/images/fetched-s1:1.webp")
    );
    assert_eq!(
        detail.seasons[1].poster_url.as_deref(),
        Some("/api/images/beside-s1:2-poster.webp")
    );
}

#[test]
fn a_season_shows_the_name_written_for_it_before_the_provider_s() {
    let p = pool();
    for (id, name) in [("s1:1", "Livre 1 - L'eau"), ("s1:2", "Livre 2 - La terre")] {
        let data = TransData {
            title: Some(name.into()),
            overview: Some(format!("{name}, fetched")),
            ..Default::default()
        };
        translations::put(&p, SEASON, id, "fr", translations::TMDB, &data).unwrap();
    }
    let written = TitleEdit {
        title: Some("Written".into()),
        ..TitleEdit::default()
    };
    let season = Title {
        kind: SEASON,
        id: "s1:2",
    };
    title_edits::write(&p, season, &written).unwrap();
    let mut detail = two_seasons();

    overlay_show_detail(&p, &mut detail, "fr").unwrap();

    let named: Vec<_> = detail
        .seasons
        .iter()
        .map(|s| (s.name.as_deref(), s.overview.as_deref()))
        .collect();
    assert_eq!(
        named,
        [
            (Some("Livre 1 - L'eau"), Some("Livre 1 - L'eau, fetched")),
            (Some("Written"), Some("Livre 2 - La terre, fetched")),
        ]
    );
}

#[test]
fn a_season_the_provider_only_numbers_takes_its_english_name_or_none() {
    let p = pool();
    let names = [
        ("s1:1", "ko", "시즌 1"),
        ("s1:1", "en", "Book One: Water"),
        ("s1:2", "ko", "시즌 2"),
        ("s1:2", "en", "Season 2"),
    ];
    for (id, lang, name) in names {
        let data = TransData {
            title: Some(name.into()),
            ..Default::default()
        };
        translations::put(&p, SEASON, id, lang, translations::TMDB, &data).unwrap();
    }
    let mut detail = two_seasons();

    overlay_show_detail(&p, &mut detail, "ko").unwrap();

    assert_eq!(detail.seasons[0].name.as_deref(), Some("Book One: Water"));
    assert_eq!(detail.seasons[1].name, None);
}
