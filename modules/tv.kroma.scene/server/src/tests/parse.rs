//! The scene-name corpus: what [`parse_release_name`] reads out of a release
//! name, and what it refuses to read.

use super::*;

#[test]
fn parses_classic_movie_names() {
    let r = p("The.Matrix.1999.1080p.BluRay.x265-KROMASCENE");
    assert_eq!(r.title, "The Matrix");
    assert_eq!(r.year, Some(1999));
    assert_eq!(r.resolution, Some(Res::R1080));
    assert_eq!(r.codec, Some(Codec::Hevc));
    assert_eq!(r.source, Some(Source::BluRay));
    assert_eq!(r.group.as_deref(), Some("KROMASCENE"));
    assert!(!r.full_season && r.season.is_none());
}

#[test]
fn a_language_or_completeness_tag_trailing_the_title_is_not_part_of_it() {
    assert_eq!(
        p("Stargate Atlantis iNTEGRALE MULTi").title,
        "Stargate Atlantis"
    );
    assert_eq!(
        p("Stargate.Atlantis.INTEGRALE.MULTi.1080p.BluRay.x265").title,
        "Stargate Atlantis"
    );
    assert_eq!(
        p("Stargate Atlantis COMPLETE SERIES MULTI").title,
        "Stargate Atlantis"
    );
    assert_eq!(p("Kaamelott.Integrale.FRENCH.1080p").title, "Kaamelott");
    assert_eq!(
        p("Le.Bureau.des.Legendes.S01.MULTi.1080p").title,
        "Le Bureau des Legendes"
    );
}

#[test]
fn the_same_words_inside_a_title_are_left_alone() {
    assert_eq!(
        p("A.Complete.Unknown.2024.1080p.WEB-DL").title,
        "A Complete Unknown"
    );
    assert_eq!(
        p("The.French.Dispatch.2021.1080p.BluRay").title,
        "The French Dispatch"
    );
    assert_eq!(
        p("The French Connection 1971 1080p").title,
        "The French Connection"
    );
    assert_eq!(p("The.Complete.Unknown").title, "The Complete Unknown");
}

#[test]
fn a_name_that_is_nothing_but_tags_keeps_a_title_rather_than_matching_everything() {
    assert_eq!(p("MULTi.FRENCH.1080p").title, "MULTi");
}

#[test]
fn parses_modern_web_names_with_hdr_and_dv() {
    let r = p("Dune Part Two 2024 2160p WEB-DL DV HDR10 HEVC DDP5.1-GRP");
    assert_eq!(r.title, "Dune Part Two");
    assert_eq!(r.year, Some(2024));
    assert_eq!(r.resolution, Some(Res::R2160));
    assert_eq!(r.source, Some(Source::WebDl));
    assert_eq!(r.codec, Some(Codec::Hevc));
    assert!(r.hdr && r.dolby_vision);
}

#[test]
fn keeps_the_last_year_for_year_titles() {
    let r = p("2001.A.Space.Odyssey.1968.2160p.UHD.BluRay.x265");
    assert_eq!(r.title, "2001 A Space Odyssey");
    assert_eq!(r.year, Some(1968));
    assert_eq!(r.resolution, Some(Res::R2160));
}

#[test]
fn a_daily_episode_reads_the_date_it_aired() {
    let r = p("Show.Name.2024.05.01.1080p.WEB-DL.x264-GRP");

    assert_eq!(r.air_date, Some(AirDate::new(2024, 5, 1)));
    assert_eq!(r.title, "Show Name");
}

#[test]
fn an_air_date_written_with_hyphens_reads_the_same() {
    let r = p("Show.2024-05-01.1080p.WEB");

    assert_eq!(r.air_date, Some(AirDate::new(2024, 5, 1)));
    assert_eq!(r.title, "Show");
}

#[test]
fn a_year_in_a_film_name_is_not_an_air_date() {
    let r = p("Blade.Runner.2049.2017.2160p.BluRay.x265");

    assert_eq!(r.air_date, None);
    assert_eq!(r.year, Some(2017));
}

#[test]
fn a_film_whose_name_ends_in_a_year_keeps_it_in_its_title() {
    let r = p("Wonder Woman 1984 (2020) MULTi 1080p WEB-DL x264");

    assert_eq!(r.title, "Wonder Woman 1984");
    assert_eq!(r.year, Some(2020));
}

#[test]
fn a_year_before_an_air_date_ends_the_title() {
    let r = p("The.Daily.Show.1996.2024.05.01.1080p.WEB");

    assert_eq!(r.title, "The Daily Show");
    assert_eq!(r.air_date, Some(AirDate::new(2024, 5, 1)));
}

#[test]
fn an_air_date_travels_as_the_day_it_names() {
    let json = serde_json::to_string(&AirDate::new(2024, 5, 1)).unwrap();

    assert_eq!(json, r#""2024-05-01""#);
    assert_eq!(
        serde_json::from_str::<AirDate>(&json).unwrap(),
        AirDate::new(2024, 5, 1)
    );
    assert!(serde_json::from_str::<AirDate>(r#""2024-13-01""#).is_err());
}

#[test]
fn proper_repack_flags_and_group_edge_cases() {
    let r = p("Movie.2021.PROPER.1080p.WEB-DL.x264");
    assert!(r.proper);
    // Trailing token is "x264": known, so no group is invented.
    assert_eq!(r.group, None);

    let r = p("Spider-Man.2002.REPACK.1080p.BluRay.x264");
    assert!(r.repack);
    assert_eq!(r.title, "Spider-Man");
}

#[test]
fn source_codec_and_group_edge_branches() {
    // "WEB" then "RIP" split across tokens resolves to WEBRip.
    assert_eq!(p("Show.S01E01.WEB.RIP.x264").source, Some(Source::WebRip));
    // A bare "WEB" (weaker) must not downgrade an explicit WEBRip already seen.
    assert_eq!(
        p("Movie.2020.WEBRip.WEB.1080p.x264").source,
        Some(Source::WebRip)
    );
    // Remux overrides a co-present BluRay tag.
    assert_eq!(
        p("Movie.2019.2160p.BluRay.REMUX.HEVC").source,
        Some(Source::Remux)
    );
    // AV1 codec + single-token WEB-DL + a real -GROUP tag.
    let r = p("Movie.2020.1080p.WEB-DL.AV1-GRP");
    assert_eq!(r.codec, Some(Codec::Av1));
    assert_eq!(r.source, Some(Source::WebDl));
    assert_eq!(r.group.as_deref(), Some("GRP"));
    // The known trailing token "DL" of WEB-DL is not mistaken for a group.
    assert_eq!(p("Movie.2021.1080p.WEB-DL").group, None);
    // Concatenated multi-episode span ("S01E01E02").
    let e = p("Show.S01E01E02.1080p.WEB.x265");
    assert_eq!(
        (e.season, e.episode, e.episode_end),
        (Some(1), Some(1), Some(2))
    );
    // A spelled-out season over 100 is ignored.
    assert_eq!(p("Show Season 200 1080p WEB").season, None);
    // A 3-digit "SxxxEyy" code is not a valid episode marker.
    let x = p("Thing.S100E01.1080p.WEB");
    assert_eq!((x.season, x.episode), (None, None));
    // Dimensions stay a resolution, never an episode.
    let d = p("Film.2020.1920x1080.WEBRip.x264");
    assert_eq!(d.resolution, Some(Res::R1080));
    assert_eq!((d.season, d.episode), (None, None));
}

#[test]
fn every_spelling_of_a_cam_tag_is_a_cam_source() {
    let tags = "CAM HDCAM HD-CAM HQCAM HQ-CAM CAMRip CAM-Rip HDCAMRip TS HDTS HD-TS TSRip TS-Rip \
                HDTSRip HDTS-Rip TELESYNC HDTELESYNC TELECINE SCREENER DVDSCR DVDSCREENER WORKPRINT";

    let sources: Vec<Option<Source>> = tags
        .split_whitespace()
        .map(|tag| p(&format!("Movie.2020.1080p.{tag}.x264-GRP")).source)
        .collect();

    assert_eq!(sources, [Some(Source::Cam); 22]);
}

#[test]
fn dolby_vision_spelled_out_across_two_tokens_is_still_dolby_vision() {
    let r = p("Movie.2024.2160p.WEB-DL.Dolby.Vision.HEVC");
    assert!(r.dolby_vision);
    assert!(!p("Movie.2024.2160p.WEB-DL.Vision.HEVC").dolby_vision);
}
