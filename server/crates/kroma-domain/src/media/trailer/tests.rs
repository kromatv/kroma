use super::*;

fn video(line: &str) -> TmdbVideo {
    let mut words = line.splitn(5, ' ').map(str::to_string);
    let mut next = || words.next().unwrap();
    TmdbVideo {
        key: next(),
        iso_639_1: next(),
        kind: next(),
        published_at: Some(next()),
        name: next(),
        site: "YouTube".into(),
        official: true,
    }
}

fn superman() -> Vec<TmdbVideo> {
    [
        "asl en Trailer 2025-09-16 Official American Sign Language Trailer",
        "tickets-en en Trailer 2025-06-11 Tickets on Sale Now",
        "vost fr Trailer 2025-06-14 Superman | Réservez vos places VOST",
        "tickets-vf fr Trailer 2025-06-14 Superman | Réservez vos places (VF)",
        "vf fr Trailer 2025-05-14 Superman | Bande-annonce (VF)",
        "vostfr fr Trailer 2025-05-14 Superman | Bande-annonce (VOST)",
        "en en Trailer 2025-05-14 Official Trailer",
        "teaser-vf fr Teaser 2024-12-19 Teaser officiel (VF)",
        "krypto en Teaser 2025-07-11 Krypto is one of a kind.",
    ]
    .map(video)
    .into()
}

fn keys(trailers: &[Trailer]) -> Vec<&str> {
    trailers.iter().map(|t| t.video.as_str()).collect()
}

#[test]
fn the_dubbed_main_trailer_comes_first_for_a_french_viewer() {
    let ranked = rank_trailers(&superman(), "fr-FR", Some("en"));

    assert_eq!(ranked[0].video, "vf");
    assert_eq!(ranked[0].version, TrailerVersion::Localized);
}

#[test]
fn a_subtitled_trailer_follows_every_dubbed_one() {
    let ranked = rank_trailers(&superman(), "fr", Some("en"));

    let versions: Vec<TrailerVersion> = ranked.iter().map(|t| t.version).collect();
    assert_eq!(&keys(&ranked)[..3], &["vf", "tickets-vf", "teaser-vf"]);
    assert!(versions.windows(2).all(|pair| pair[0] <= pair[1]));
}

#[test]
fn the_original_main_trailer_beats_its_promotions_for_an_english_viewer() {
    let ranked = rank_trailers(&superman(), "en", Some("en"));

    assert_eq!(&keys(&ranked)[..2], &["en", "asl"]);
}

#[test]
fn a_viewer_with_no_trailer_in_their_language_gets_the_original_one() {
    let ranked = rank_trailers(&superman(), "de", Some("en"));

    assert_eq!(ranked[0].video, "en");
    assert_eq!(ranked[0].version, TrailerVersion::Original);
}

#[test]
fn the_original_language_beats_english_for_a_foreign_title() {
    let videos = vec![
        video("en en Trailer 2024-01-01 Official Trailer"),
        video("ko ko Trailer 2023-01-01 공식 예고편 Trailer"),
    ];

    let ranked = rank_trailers(&videos, "fr", Some("ko"));

    assert_eq!(keys(&ranked), vec!["ko", "en"]);
}

#[test]
fn clips_and_videos_off_youtube_are_left_out() {
    let mut vimeo = video("v fr Trailer 2024-01-01 Bande-annonce");
    vimeo.site = "Vimeo".into();
    let videos = vec![vimeo, video("c fr Clip 2024-01-01 Extrait")];

    let ranked = rank_trailers(&videos, "fr", None);

    assert!(ranked.is_empty());
}

#[test]
fn a_trailer_named_in_a_script_without_spaces_is_still_a_main_trailer() {
    let chinese = mentions("《超人》官方預告片", TRAILER_WORDS);
    let japanese = mentions("映画『スーパーマン』本予告", TRAILER_WORDS);
    let korean = mentions("슈퍼맨 메인 예고편", TRAILER_WORDS);
    let russian = mentions("Супермен — официальный трейлер", TRAILER_WORDS);

    assert!(chinese && japanese && korean && russian);
}

#[test]
fn subtitles_are_recognised_in_a_name_written_without_spaces() {
    let chinese = mentions("超人 預告片 中文字幕版", SUBTITLED);
    let korean = mentions("슈퍼맨 예고편 한글자막", SUBTITLED);
    let russian = mentions("Супермен трейлер с субтитрами", SUBTITLED);
    let dubbed = mentions("超人 國語配音版", SUBTITLED);

    assert!(chinese && korean && russian);
    assert!(!dubbed);
}

#[test]
fn vost_is_found_inside_vostfr_but_not_inside_another_word() {
    let subtitled = mentions("Bande-annonce VOSTFR", SUBTITLED);
    let unrelated = mentions("La Comunidad", &["omu"]);

    assert!(subtitled);
    assert!(!unrelated);
}

#[test]
fn a_promotion_word_inside_a_longer_one_is_no_promotion() {
    for name in ["Climax | Official Trailer", "Aslan | Official Trailer"] {
        let videos = [
            video("tickets en Trailer 2025-06-11 Tickets on Sale Now"),
            video(&format!("main en Trailer 2025-05-14 {name}")),
        ];

        let ranked = rank_trailers(&videos, "en", Some("en"));

        assert_eq!(keys(&ranked), ["main", "tickets"], "{name}");
    }
}

#[test]
fn an_official_trailer_beats_a_newer_one_a_fan_made() {
    let fan_made = TmdbVideo {
        official: false,
        ..video("fan en Trailer 2025-06-11 Trailer")
    };
    let videos = [fan_made, video("official en Trailer 2025-05-14 Trailer")];

    let ranked = rank_trailers(&videos, "en", Some("en"));

    assert_eq!(keys(&ranked), ["official", "fan"]);
}
