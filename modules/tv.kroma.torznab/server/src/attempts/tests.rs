use super::*;

#[test]
fn attempts_order_ids_first_then_text_fallback() {
    let caps = Caps {
        search_tmdb: true,
        search_imdb: true,
        ..Caps::default()
    };
    let q = EngineQuery::Movie {
        tmdb_id: Some(603),
        imdb_id: Some("tt0133093".into()),
        title: "The Matrix".into(),
        year: Some(1999),
    };
    let a = attempts(&q, &caps);
    assert_eq!(a.len(), 3);
    assert!(a[0].contains(&("tmdbid", "603".to_string())));
    assert!(
        a[1].contains(&("imdbid", "0133093".to_string())),
        "tt prefix stripped"
    );
    assert!(a[2].contains(&("q", "The Matrix 1999".to_string())));

    let a = attempts(&q, &Caps::default());
    assert_eq!(a.len(), 1);
}

#[test]
fn episode_and_season_attempts() {
    let caps = Caps {
        tv_search_tmdb: true,
        ..Caps::default()
    };
    let q = EngineQuery::Episode {
        tmdb_id: Some(1396),
        title: "Breaking Bad".into(),
        season: 1,
        episode: 2,
    };
    let a = attempts(&q, &caps);
    assert_eq!(a.len(), 2);
    assert!(a[0].contains(&("ep", "2".to_string())));
    assert!(a[1].contains(&("q", "Breaking Bad S01E02".to_string())));

    let q = EngineQuery::Season {
        tmdb_id: None,
        title: "Breaking Bad".into(),
        season: 3,
    };
    let a = attempts(&q, &caps);
    assert_eq!(a.len(), 1);
    assert!(a[0].contains(&("q", "Breaking Bad S03".to_string())));
}

#[test]
fn movie_without_ids_only_text_attempt() {
    let caps = Caps {
        search_tmdb: true,
        search_imdb: true,
        ..Caps::default()
    };
    let q = EngineQuery::Movie {
        tmdb_id: None,
        imdb_id: None,
        title: "Heat".into(),
        year: None,
    };
    let a = attempts(&q, &caps);
    assert_eq!(a.len(), 1);
    assert!(a[0].contains(&("t", "search".to_string())));
    assert!(a[0].contains(&("q", "Heat".to_string())));
}

#[test]
fn movie_text_attempt_includes_year_when_present() {
    let q = EngineQuery::Movie {
        tmdb_id: None,
        imdb_id: None,
        title: "Dune".into(),
        year: Some(2021),
    };
    let a = attempts(&q, &Caps::default());
    assert_eq!(a.len(), 1);
    assert!(a[0].contains(&("q", "Dune 2021".to_string())));
}

#[test]
fn season_with_tmdb_yields_pack_then_text() {
    let caps = Caps {
        tv_search_tmdb: true,
        ..Caps::default()
    };
    let q = EngineQuery::Season {
        tmdb_id: Some(1396),
        title: "Breaking Bad".into(),
        season: 1,
    };
    let a = attempts(&q, &caps);
    assert_eq!(a.len(), 2);
    assert!(a[0].contains(&("t", "tvsearch".to_string())));
    assert!(a[0].contains(&("season", "1".to_string())));
    assert!(a[1].contains(&("q", "Breaking Bad S01".to_string())));
}

#[test]
fn a_tracker_that_advertises_no_tv_id_search_is_only_ever_asked_in_words() {
    let caps = Caps::default();

    let episode = EngineQuery::Episode {
        tmdb_id: Some(1396),
        title: "Breaking Bad".into(),
        season: 1,
        episode: 2,
    };
    let a = attempts(&episode, &caps);
    assert_eq!(a.len(), 1);
    assert!(a[0].contains(&("q", "Breaking Bad S01E02".to_string())));

    let season = EngineQuery::Season {
        tmdb_id: Some(1396),
        title: "Breaking Bad".into(),
        season: 3,
    };
    let a = attempts(&season, &caps);
    assert_eq!(a.len(), 1);
    assert!(a[0].contains(&("q", "Breaking Bad S03".to_string())));
}

#[test]
fn a_tracker_that_takes_a_season_gets_a_structured_tvsearch() {
    let caps = Caps {
        tv_search_season: true,
        ..Caps::default()
    };

    let episode = EngineQuery::Episode {
        tmdb_id: None,
        title: "House of the Dragon".into(),
        season: 3,
        episode: 8,
    };
    let a = attempts(&episode, &caps);
    assert_eq!(a.len(), 2, "structured tvsearch, then free text");
    assert!(a[0].contains(&("t", "tvsearch".to_string())));
    assert!(
        a[0].contains(&("q", "House of the Dragon".to_string())),
        "the bare title"
    );
    assert!(a[0].contains(&("season", "3".to_string())));
    assert!(a[0].contains(&("ep", "8".to_string())));
    assert!(a[1].contains(&("q", "House of the Dragon S03E08".to_string())));

    let season = EngineQuery::Season {
        tmdb_id: None,
        title: "House of the Dragon".into(),
        season: 3,
    };
    let a = attempts(&season, &caps);
    assert_eq!(a.len(), 2);
    assert!(a[0].contains(&("season", "3".to_string())));
    assert!(!a[0].iter().any(|(k, _)| *k == "ep"));
}

#[test]
fn an_id_capable_tracker_still_tries_the_id_first() {
    let caps = Caps {
        tv_search_tmdb: true,
        tv_search_season: true,
        ..Caps::default()
    };
    let q = EngineQuery::Episode {
        tmdb_id: Some(1396),
        title: "Breaking Bad".into(),
        season: 1,
        episode: 2,
    };
    let a = attempts(&q, &caps);
    assert_eq!(a.len(), 3, "tmdbid, then q+season+ep, then free text");
    assert!(a[0].contains(&("tmdbid", "1396".to_string())));
    assert!(a[1].contains(&("q", "Breaking Bad".to_string())));
    assert!(a[2].contains(&("t", "search".to_string())));
}

#[test]
fn movie_tmdb_only_when_imdb_cap_absent() {
    let caps = Caps {
        search_tmdb: true,
        search_imdb: false,
        ..Caps::default()
    };
    let q = EngineQuery::Movie {
        tmdb_id: Some(603),
        imdb_id: Some("tt0133093".into()),
        title: "The Matrix".into(),
        year: None,
    };
    let a = attempts(&q, &caps);
    assert_eq!(a.len(), 2);
    assert!(a[0].contains(&("tmdbid", "603".to_string())));
    assert!(a[1].contains(&("t", "search".to_string())));
}
