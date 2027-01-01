use super::*;
use crate::model::flags::{Audience, Flag};
use crate::services::flags;
use crate::services::on_screen::test_support::{seed_film_with_a_song, soundtracks_at};

#[test]
fn a_stage_retried_twice_waits_once() {
    let state = test_state();

    for id in ["a", "b", "a"] {
        requeue_stage(&state, ("item", id), "embed").unwrap();
    }

    assert_eq!(pending(&state, "embed"), 2);
}

#[test]
fn a_show_and_a_film_are_both_enriched_as_items() {
    let state = test_state();
    seed_movie(&state, "m1");
    seed_show_episode(&state, "sh1", "ep1");
    exec(&state, "UPDATE shows SET metadata='{\"title\":\"S\"}'");

    requeue_stage(&state, ("item", "m1"), "metadata").unwrap();
    requeue_stage(&state, ("show", "sh1"), "metadata").unwrap();

    let show = db::get_show(&state.db, "sh1").unwrap().unwrap().show;
    assert_eq!(
        queued(&state, "metadata"),
        [subject("item", "m1"), subject("item", "sh1")]
    );
    assert!(show.metadata.is_none());
}

#[test]
fn a_show_retries_a_stage_for_each_of_its_episodes() {
    let state = test_state();
    seed_series(&state);

    for stage in ["probe", "storyboard", "subtitles"] {
        requeue_stage(&state, ("show", "sh1"), stage).unwrap();

        assert_eq!(pending(&state, stage), 3, "{stage}");
    }
}

#[test]
fn an_item_retries_a_stage_for_itself_alone() {
    let state = test_state();
    seed_movie(&state, "m1");

    for stage in ["probe", "storyboard", "subtitles"] {
        requeue_stage(&state, ("item", "m1"), stage).unwrap();

        assert_eq!(pending(&state, stage), 1, "{stage}");
    }
}

#[test]
fn an_element_that_is_gone_has_no_file_and_no_season_to_retry() {
    let state = test_state();

    for (kind, stage) in [
        ("item", "probe"),
        ("item", "markers"),
        ("item", "credits"),
        ("show", "probe"),
        ("show", "markers"),
        ("show", "storyboard"),
    ] {
        requeue_stage(&state, (kind, "ghost"), stage).unwrap();

        assert_eq!(pending(&state, stage), 0, "{kind} {stage}");
    }
}

#[test]
fn a_picture_or_subtitle_stage_is_still_queued_for_an_item_that_vanished() {
    let state = test_state();

    requeue_stage(&state, ("item", "vanished"), "storyboard").unwrap();
    requeue_stage(&state, ("item", "vanished"), "subtitles").unwrap();

    assert_eq!(pending(&state, "storyboard"), 1);
    assert_eq!(pending(&state, "subtitles"), 1);
}

#[test]
fn a_film_has_no_season_to_retry_markers_for() {
    let state = test_state();
    seed_movie(&state, "m1");

    requeue_stage(&state, ("item", "m1"), "markers").unwrap();

    assert_eq!(pending(&state, "markers"), 0);
}

#[test]
fn retrying_credits_queues_a_film_and_nothing_for_an_episode() {
    let state = test_state();
    seed_movie(&state, "m1");
    seed_show_episode(&state, "sh1", "ep1");

    for element in [("item", "m1"), ("item", "ep1"), ("show", "sh1")] {
        requeue_stage(&state, element, "credits").unwrap();
    }

    assert_eq!(queued(&state, "credits"), [subject("item", "m1")]);
}

#[test]
fn a_stage_nobody_defined_is_refused() {
    let state = test_state();

    let refused = stage_for(&state, "item", "x", "bogus-stage").unwrap_err();

    assert_eq!(refused.to_string(), r#"unknown stage "bogus-stage""#);
}

#[test]
fn a_show_makes_the_clip_of_its_opening_episode_again_and_a_short_film_makes_none() {
    let state = test_state();
    seed_series(&state);
    seed_movie(&state, "short");
    exec(
        &state,
        "UPDATE items SET duration_ms = CASE kind WHEN 'movie' THEN 60000 ELSE 2700000 END, \
         abs_path = '/a/' || id",
    );
    let made = state.config.data_dir.join("previews/ep1.from");
    std::fs::create_dir_all(made.parent().unwrap()).unwrap();
    std::fs::write(&made, "10:20").unwrap();

    requeue_stage(&state, ("show", "sh1"), "preview").unwrap();
    assert_eq!(pending(&state, "preview"), 0, "clips are off");
    flags::choose(&state, Flag::PreviewClips, &Audience::Everyone);
    requeue_stage(&state, ("show", "sh1"), "preview").unwrap();
    requeue_stage(&state, ("item", "short"), "preview").unwrap();

    assert_eq!(queued(&state, "preview"), [subject("item", "ep1")]);
    assert!(!made.exists());
}

#[test]
fn the_songs_of_a_film_are_looked_for_again_only_where_its_soundtrack_is_known() {
    let state = test_state();
    soundtracks_at(&state.config.data_dir.join("soundtracks.db"));
    seed_film_with_a_song(&state, "known");
    seed_movie(&state, "unknown");

    requeue_stage(&state, ("item", "known"), "songs").unwrap();
    assert_eq!(pending(&state, "songs"), 0, "it is off");
    flags::choose(&state, Flag::OnScreen, &Audience::Everyone);
    requeue_stage(&state, ("item", "known"), "songs").unwrap();
    requeue_stage(&state, ("item", "unknown"), "songs").unwrap();

    assert_eq!(queued(&state, "songs"), [subject("item", "known")]);
}
