use std::cmp::Ordering;

use super::*;

fn better(f: &Fixture, a: (&str, Candidate), b: (&str, Candidate)) -> Ordering {
    let a = f.judge_with(a.0, a.1, movie()).unwrap();
    let b = f.judge_with(b.0, b.1, movie()).unwrap();
    rank(&a, &b)
}

fn beats(name: &str, other: &str) -> bool {
    let order = better(&fixture(), (name, cand(6, 10)), (other, cand(6, 10)));
    order == Ordering::Greater
}

const NAME: &str = "Movie.2020.1080p.WEB-DL.x265";

fn between(a: Candidate, b: Candidate) -> Ordering {
    better(&fixture(), (NAME, a), (NAME, b))
}

#[test]
fn hevc_outranks_h264_at_the_same_quality() {
    assert!(beats(
        "Movie.2020.1080p.BluRay.x265-GRP",
        "Movie.2020.1080p.BluRay.x264-GRP"
    ));
}

#[test]
fn bluray_and_web_dl_share_a_tier_so_hevc_decides() {
    assert!(beats(NAME, "Movie.2020.1080p.BluRay.x264"));
}

#[test]
fn a_web_dl_outranks_a_webrip() {
    assert!(beats(
        "Movie.2020.1080p.WEB-DL.x264",
        "Movie.2020.1080p.WEBRip.x264"
    ));
}

#[test]
fn the_profile_resolution_outranks_a_lower_one_whatever_its_codec() {
    assert!(beats(
        "Movie.2020.1080p.WEB-DL.x264",
        "Movie.2020.720p.BluRay.x265"
    ));
}

#[test]
fn a_2160p_profile_ranks_2160p_first() {
    let f = fixture_with(LegacySettings {
        resolution: Res::R2160,
        max_gb_movie: 60,
        ..legacy()
    });

    let order = better(
        &f,
        ("Movie.2020.2160p.WEB-DL.x264", cand(20, 10)),
        ("Movie.2020.1080p.BluRay.x265", cand(10, 10)),
    );

    assert_eq!(order, Ordering::Greater);
}

#[test]
fn hdr_outranks_sdr_at_the_same_quality_and_codec() {
    assert!(beats("Movie.2020.1080p.WEB-DL.DV.x265", NAME));
}

#[test]
fn a_proper_outranks_the_release_it_fixes() {
    assert!(beats("Movie.2020.PROPER.1080p.WEB-DL.x265", NAME));
}

#[test]
fn indexer_priority_breaks_a_tie_before_seeders() {
    let preferred = Candidate {
        indexer_priority: 25,
        ..cand(6, 3)
    };

    assert_eq!(between(preferred, cand(6, 300)), Ordering::Greater);
}

#[test]
fn many_seeders_outrank_a_few() {
    assert_eq!(between(cand(6, 80), cand(6, 3)), Ordering::Greater);
}

#[test]
fn seeders_do_not_rank_a_release_that_reports_none_against_one_that_does() {
    let swarmless = Candidate {
        seeders: None,
        ..cand(6, 0)
    };

    assert_eq!(between(swarmless, cand(6, 300)), Ordering::Equal);
}

#[test]
fn a_size_near_the_preferred_one_outranks_an_outlier() {
    assert_eq!(between(cand(7, 30), cand(2, 30)), Ordering::Greater);
}

#[test]
fn a_season_pack_outranks_the_same_quality_one_episode_at_a_time() {
    let f = fixture();
    let pack = f
        .judge(
            "Show.S01.1080p.WEB-DL.x265",
            20,
            10,
            Target::Season {
                season: 1,
                episodes: 10,
            },
        )
        .unwrap();
    let single = f
        .judge(
            "Show.S01E01.1080p.WEB-DL.x265",
            2,
            10,
            Target::Episode {
                season: 1,
                episode: 1,
            },
        )
        .unwrap();

    let order = rank(&pack, &single);

    assert_eq!(order, Ordering::Greater);
}

fn against_usenet(usenet: &str, torrent: &str) -> Ordering {
    let mut f = fixture();
    f.profile.preferred_protocol = "usenet".into();
    let posted = Candidate {
        seeders: None,
        protocol: "usenet",
        ..cand(6, 0)
    };
    better(&f, (usenet, posted), (torrent, cand(6, 300)))
}

#[test]
fn the_preferred_protocol_wins_a_tie_on_quality_and_formats() {
    assert_eq!(against_usenet(NAME, NAME), Ordering::Greater);
}

#[test]
fn a_better_quality_beats_the_preferred_protocol() {
    let lower = "Movie.2020.720p.WEB-DL.x265";

    assert_eq!(against_usenet(lower, NAME), Ordering::Less);
}

fn judged() -> Judged {
    fixture().judge_with(NAME, cand(6, 30), movie()).unwrap()
}

#[test]
fn a_known_size_outranks_an_unknown_one_and_a_smaller_one_wins_with_no_preference() {
    let sized = |size_bytes: Option<u64>| Judged {
        size_bytes,
        preferred_bytes: None,
        ..judged()
    };

    let known_first = rank(&sized(Some(9)), &sized(None));
    let smaller_first = rank(&sized(Some(5)), &sized(Some(9)));

    assert_eq!(known_first, Ordering::Greater);
    assert_eq!(smaller_first, Ordering::Less);
}

#[test]
fn a_release_nobody_seeds_ranks_below_one_with_a_seeder() {
    let seeded = |seeders: u32| Judged {
        seeders: Some(seeders),
        ..judged()
    };

    assert_eq!(rank(&seeded(0), &seeded(1)), Ordering::Less);
}
