use super::*;

#[test]
fn the_last_year_and_season_a_name_may_carry_are_read() {
    assert_eq!(p("Movie.2035.1080p.WEB").year, Some(2035));
    assert_eq!(p("Show.Season.100.1080p.WEB").season, Some(100));
    assert_eq!(p("Show.50x02.1080p.WEB").season, Some(50));
}

#[test]
fn a_frame_as_wide_or_as_tall_as_a_resolution_is_that_resolution() {
    assert_eq!(p("Movie.2020.1920x800.WEB").resolution, Some(Res::R1080));
    assert_eq!(p("Movie.2020.1440x1080.WEB").resolution, Some(Res::R1080));
}

#[test]
fn a_group_is_a_short_tag_with_a_letter_that_names_nothing_else() {
    let group = |tail: &str| p(&format!("Movie.2020.1080p.WEB.x264-{tail}")).group;

    assert_eq!(
        group("ABCDEFGHIJKLMNOPQRST"),
        Some("ABCDEFGHIJKLMNOPQRST".into())
    );
    assert_eq!(group("ABCDEFGHIJKLMNOPQRSTU"), None);
    assert_eq!(group("G1"), Some("G1".into()));
    assert_eq!(group("1234"), None);
    assert_eq!(group("BluRay"), None);
    assert_eq!(group("1080p"), None);
}

#[test]
fn a_range_holds_both_its_ends() {
    let set = single(Spec::Year {
        min: Some(2020),
        max: Some(2020),
    });

    assert_eq!(names(&set, "Movie.2020.1080p.WEB", None), ["x"]);
}

#[test]
fn an_audio_condition_is_met_by_any_track() {
    let set = single(Spec::Audio {
        codec: Some(AudioCodec::Eac3),
        min_channels: None,
    });
    let track = |codec: AudioCodec| AudioFact {
        language: None,
        codec: Some(codec),
        channels: None,
    };
    let mut facts = Facts::from_release("Movie.2020", &p("Movie.2020"), None);
    facts.audio = vec![track(AudioCodec::Aac), track(AudioCodec::Eac3)];

    let matched = set.matching(&facts, None);

    assert_eq!(matched.len(), 1);
}

#[test]
fn a_name_that_states_no_audio_yields_no_track() {
    let facts = |name: &str| Facts::from_release(name, &p(name), None);

    assert!(facts("Movie.2020.1080p.WEB").audio.is_empty());
    assert_eq!(facts("Movie.2020.1080p.WEB.AC3").audio.len(), 1);
}

#[test]
fn a_range_written_backwards_says_both_ends() {
    let refused = FormatSet::compile(&[CustomFormat {
        id: "x".into(),
        name: "X".into(),
        conditions: vec![spec(Spec::Year {
            min: Some(2021),
            max: Some(2020),
        })],
    }])
    .err()
    .unwrap();

    assert!(refused.reason.contains("range 2021 > 2020"));
}

#[test]
fn a_repack_and_a_proper_each_add_a_revision() {
    let f = fixture();

    assert_eq!(f.evaluate("Movie.2020.1080p.WEB").revision, 1);
    assert_eq!(f.evaluate("Movie.2020.PROPER.1080p.WEB").revision, 2);
    assert_eq!(f.evaluate("Movie.2020.REPACK.1080p.WEB").revision, 2);
}

#[test]
fn only_a_revised_release_has_a_revision_line_and_a_film_is_no_pack() {
    let f = fixture();
    let counted = |name: &str| -> Vec<(String, i32)> {
        let judged = f.judge(name, 6, 40, movie()).unwrap();
        let lines = judged.breakdown.into_iter();
        lines
            .filter(|line| ["revision", "season-pack"].contains(&line.rule.as_str()))
            .map(|line| (line.rule, line.delta))
            .collect()
    };

    assert_eq!(counted("Movie.2020.1080p.WEB-DL.x265"), []);
    assert_eq!(
        counted("Movie.2020.PROPER.1080p.WEB-DL.x265"),
        [("revision".into(), 1)]
    );
}

#[test]
fn a_quality_with_no_size_limit_takes_any_size() {
    let mut f = fixture();
    f.sizes.movie.clear();

    let judged = f.judge("Movie.2020.1080p.WEB-DL.x265", 9000, 40, movie());

    assert!(judged.is_ok());
}

#[test]
fn a_release_right_at_a_limit_is_taken() {
    let name = "Movie.2020.1080p.WEB-DL.x265";
    let mut f = fixture();
    f.sizes.movie_runtime = 1;
    for limit in &mut f.sizes.movie {
        (limit.min, limit.max) = (1024.0, Some(1024.0));
    }
    f.profile.min_format_score = f.evaluate(name).format_score;

    let taken = f.judge(name, 1, legacy().min_seeders, movie());
    f.profile.min_format_score += 1;
    let refused = f.judge(name, 1, 40, movie());

    assert!(taken.is_ok());
    assert_eq!(rule(refused), "format-score");
}

#[test]
fn size_decides_within_one_class_of_swarm_and_never_across_two() {
    let f = fixture();
    let judged = |seeders: u32, size: u64| Judged {
        seeders: Some(seeders),
        size_bytes: Some(size),
        preferred_bytes: Some(5),
        ..f.judge("Movie.2020.1080p.WEB-DL.x265", 6, 30, movie())
            .unwrap()
    };

    for (fewest, most) in [(1, 4), (5, 19), (20, 49), (50, 900)] {
        assert!(rank(&judged(fewest, 5), &judged(most, 9)).is_gt());
        assert!(rank(&judged(fewest, 9), &judged(fewest - 1, 5)).is_gt());
    }
}
