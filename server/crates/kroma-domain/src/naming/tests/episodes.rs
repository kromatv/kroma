use super::*;

#[test]
fn an_episode_under_a_bare_season_folder_falls_back_to_the_library_folder() {
    assert_eq!(
        p("/tv", "/tv/Season 01/S01E02.mkv"),
        Parsed::Episode {
            show_title: "tv".into(),
            show_year: None,
            season: 1,
            episode: 2,
            episode_end: None,
            episode_title: None,
        }
    );
}

#[test]
fn a_show_whose_name_is_a_year_keeps_it() {
    for path in ["/tv/1923.S01E02.mkv", "/tv/1923/Season 1/S01E02.mkv"] {
        let Parsed::Episode {
            show_title,
            show_year,
            ..
        } = p("/tv", path)
        else {
            panic!("{path} is an episode");
        };

        assert_eq!((show_title.as_str(), show_year), ("1923", None), "{path}");
    }
}

#[test]
fn episode_show_season_layout() {
    assert_eq!(
        p(
            "/tv",
            "/tv/The Office (2005)/Season 02/The Office - S02E01 - The Dundies.mkv"
        ),
        Parsed::Episode {
            show_title: "The Office".into(),
            show_year: Some(2005),
            season: 2,
            episode: 1,
            episode_end: None,
            episode_title: Some("The Dundies".into()),
        }
    );
}

#[test]
fn shows_grouped_under_one_folder_keep_their_own_identities() {
    let one = p("/lib", "/lib/Shows/Breaking Bad/Season 01/S01E01.mkv");
    let two = p("/lib", "/lib/Shows/The Office/Season 01/S01E02.mkv");

    assert!(matches!(one, Parsed::Episode { ref show_title, .. } if show_title == "Breaking Bad"));
    assert!(matches!(two, Parsed::Episode { ref show_title, .. } if show_title == "The Office"));
}

#[test]
fn a_dump_folder_lets_each_filename_name_its_own_show() {
    let one = p("/lib", "/lib/all/Breaking.Bad.S01E01.1080p.mkv");
    let two = p("/lib", "/lib/all/The.Office.S01E01.1080p.mkv");

    assert!(matches!(one, Parsed::Episode { ref show_title, .. } if show_title == "Breaking Bad"));
    assert!(matches!(two, Parsed::Episode { ref show_title, .. } if show_title == "The Office"));
}

#[test]
fn episodes_named_only_by_their_marker_land_in_one_series() {
    let one = p("/media/4k Shows", "/media/4k Shows/S01E01.mkv");
    let two = p("/media/4k Shows", "/media/4k Shows/S01E02.mkv");

    assert!(matches!(one, Parsed::Episode { ref show_title, .. } if show_title == "4k Shows"));
    assert!(matches!(two, Parsed::Episode { ref show_title, .. } if show_title == "4k Shows"));
}

#[test]
fn episode_multi() {
    match p("/tv", "/tv/Show/Season 1/Show.S01E02-E03.mkv") {
        Parsed::Episode {
            season,
            episode,
            episode_end,
            ..
        } => {
            assert_eq!((season, episode, episode_end), (1, 2, Some(3)));
        }
        other => panic!("expected episode, got {other:?}"),
    }
}

#[test]
fn episode_nxnn_flat() {
    match p("/tv", "/tv/Firefly - 1x02 - The Train Job.mkv") {
        Parsed::Episode {
            show_title,
            season,
            episode,
            ..
        } => {
            assert_eq!((show_title.as_str(), season, episode), ("Firefly", 1, 2));
        }
        other => panic!("expected episode, got {other:?}"),
    }
}

#[test]
fn a_space_between_season_and_episode_reads_in_any_library() {
    let parsed = p("/tv", "/tv/Show/S01 E05 - Episode Title.mkv");

    assert!(matches!(
        parsed,
        Parsed::Episode { season: 1, episode: 5, ref episode_title, .. }
            if episode_title.as_deref() == Some("Episode Title")
    ));
}

#[test]
fn an_absolute_episode_in_a_series_library_joins_its_show_folder() {
    let path = Path::new("/Shows/Example Series/Ep. 259.mp4");

    let parsed = parse_episode(Path::new("/Shows"), path);

    assert_eq!(
        parsed,
        Some(Parsed::Episode {
            show_title: "Example Series".into(),
            show_year: None,
            season: 1,
            episode: 259,
            episode_end: None,
            episode_title: None,
        })
    );
}

#[test]
fn a_leading_number_under_a_season_folder_takes_that_season() {
    let path = Path::new("/Shows/Example Series/Season 2/215 - Episode Title.mp4");

    let parsed = parse_episode(Path::new("/Shows"), path);

    assert!(matches!(
        parsed,
        Some(Parsed::Episode { season: 2, episode: 215, ref show_title, ref episode_title, .. })
            if show_title == "Example Series" && episode_title.as_deref() == Some("Episode Title")
    ));
}

#[test]
fn a_long_running_season_reads_in_a_series_library() {
    let path = Path::new("/Shows/Example Series/S211E06 - Episode Title.mkv");

    let parsed = parse_episode(Path::new("/Shows"), path);

    assert!(matches!(
        parsed,
        Some(Parsed::Episode {
            season: 211,
            episode: 6,
            ..
        })
    ));
}

#[test]
fn a_series_library_leaves_out_a_name_with_no_episode_number() {
    let path = Path::new("/Shows/Example Series/Season 2/Episode Title.mp4");

    assert_eq!(parse_episode(Path::new("/Shows"), path), None);
}

#[test]
fn any_other_library_still_reads_an_unmarked_name_as_a_movie() {
    assert!(matches!(p("/m", "/m/Ep. 259.mp4"), Parsed::Movie { .. }));
}

#[test]
fn resolution_not_mistaken_for_episode() {
    // 1920x1080 must NOT parse as season 1920 / episode 1080.
    assert!(matches!(
        p("/m", "/m/Heat 1995 1920x1080.mkv"),
        Parsed::Movie { .. }
    ));
}
