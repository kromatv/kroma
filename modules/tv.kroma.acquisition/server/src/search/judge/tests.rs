use super::*;
use crate::release_flags::ReleaseFlag;
use crate::rules::files::JudgedFile;
use crate::search::test_support::TestRules;
use kroma_scene::Quality;

fn held(minutes: Option<u32>) -> JudgedFile {
    JudgedFile {
        file_id: "f1".into(),
        rel_path: None,
        season: Some(1),
        episode: Some(1),
        episode_end: None,
        release: None,
        runtime_minutes: minutes,
        evaluation: kroma_scene::Evaluation {
            quality: Quality::WebDl1080,
            quality_rank: Some(1),
            formats: Vec::new(),
            format_score: 0,
            revision: 1,
        },
        below_target: false,
    }
}

#[test]
fn a_title_is_judged_against_the_runtime_its_own_files_measure() {
    let rules = TestRules::new();

    let judge = Judge::for_title(rules.judge().rules, None, &[held(Some(22))]);

    assert_eq!(judge.runtime_minutes, Some(22));
}

#[test]
fn a_title_that_holds_nothing_leaves_the_sizes_table_to_say_how_long_a_unit_runs() {
    let rules = TestRules::new();

    let judge = Judge::for_title(rules.judge().rules, None, &[]);

    assert_eq!(judge.runtime_minutes, None);
}

#[test]
fn a_freeleech_release_says_so_on_the_view_the_admin_reads() {
    let rules = TestRules::new();
    let freeleech = Release {
        download_volume_factor: Some(0.0),
        upload_volume_factor: Some(2.0),
        ..crate::search::test_support::release("Show.S01E01.1080p.WEB-DL.x265", Some(9))
    };

    let (view, _) = rules.judge().release(
        &freeleech,
        &crate::search::test_support::indexer(0),
        &crate::search::test_support::episode_target(),
    );

    assert_eq!(
        view.flags,
        [ReleaseFlag::Freeleech, ReleaseFlag::DoubleUpload]
    );
}

#[test]
fn every_flag_a_tracker_announces_reaches_the_rules() {
    let rules = TestRules::new();
    let bonuses = Release {
        download_volume_factor: Some(0.5),
        upload_volume_factor: Some(2.0),
        ..crate::search::test_support::release("Show.S01E01.1080p.WEB-DL.x265", Some(9))
    };

    let (view, _) = rules.judge().release(
        &bonuses,
        &crate::search::test_support::indexer(0),
        &crate::search::test_support::episode_target(),
    );

    assert_eq!(
        view.flags,
        [ReleaseFlag::Halfleech, ReleaseFlag::DoubleUpload]
    );
}

#[test]
fn a_refused_release_carries_the_rule_and_what_the_sentence_needs() {
    let rules = TestRules::new();
    let cam = crate::search::test_support::release("Show.S01E01.CAM.XviD", Some(9));

    let (view, _) = rules.judge().release(
        &cam,
        &crate::search::test_support::indexer(0),
        &crate::search::test_support::episode_target(),
    );

    let refusal = view.refusal.expect("a refusal");
    assert_eq!(refusal.rule, "quality");
    assert_eq!(refusal.params["quality"], "cam");
}

#[test]
fn a_release_of_another_title_is_refused_before_the_profile_reads_it() {
    let rules = TestRules::new();
    let other = crate::search::test_support::release(
        "The.Show.Must.Go.On.S01E01.1080p.WEB-DL.x265",
        Some(9),
    );

    let (view, judged) = rules.judge().release(
        &other,
        &crate::search::test_support::indexer(0),
        &crate::search::test_support::episode_target(),
    );

    assert!(judged.is_none());
    let refusal = view.refusal.expect("a refusal");
    assert_eq!(refusal.rule, "wrong-title");
    assert_eq!(refusal.params["wantedTitle"], "Show");
}

#[test]
fn an_accepted_release_carries_no_refusal_and_a_breakdown_that_can_be_translated() {
    let rules = TestRules::new();

    let (view, _) = rules.judge().release(
        &crate::search::test_support::release("Show.S01E01.1080p.WEB-DL.x265", Some(9)),
        &crate::search::test_support::indexer(0),
        &crate::search::test_support::episode_target(),
    );

    assert!(view.refusal.is_none());
    let quality = view.breakdown.iter().find(|l| l.code == "quality").unwrap();
    assert_eq!(quality.params["quality"], "webdl-1080p");
}

fn judged_for_episode_one(title: &str) -> ScoredReleaseView {
    let rules = TestRules::new();
    let release = crate::search::test_support::release(title, Some(9));

    rules
        .judge()
        .release(
            &release,
            &crate::search::test_support::indexer(0),
            &crate::search::test_support::episode_target(),
        )
        .0
}

#[test]
fn a_release_spanning_several_episodes_answers_for_every_one_of_them() {
    let view = judged_for_episode_one("Show (2026) S01 EP (01-04) TRUE WEB-DL - 1080p - AVC");

    assert_eq!(view.episodes, Some(vec![1, 2, 3, 4]));
    let spec = crate::search::grab_spec_from_release(
        &view,
        "magnet:?xt=1",
        42,
        None,
        None,
        None,
        Vec::new(),
        false,
    );
    assert_eq!(spec.episodes, Some(vec![1, 2, 3, 4]));
}

#[test]
fn a_span_without_the_episode_searched_answers_only_for_that_episode() {
    let view = judged_for_episode_one("Show.S01E05-E08.1080p.WEB-DL.x265");

    assert_eq!(view.episodes, Some(vec![1]));
    assert_eq!(
        view.refusal.map(|r| r.rule),
        Some("wrong-episode".to_string())
    );
}

#[test]
fn a_span_of_another_season_answers_only_for_the_episode_searched() {
    let view = judged_for_episode_one("Show.S02E01-E02.1080p.WEB-DL.x265");

    assert_eq!(view.episodes, Some(vec![1]));
}

#[test]
fn a_single_episode_answers_for_the_episode_searched() {
    let view = judged_for_episode_one("Show.S01E01.1080p.WEB-DL.x265");

    assert_eq!(view.episodes, Some(vec![1]));
}
