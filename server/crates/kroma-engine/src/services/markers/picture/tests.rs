use super::*;
use crate::services::jobs::JobContext;
use crate::domain::flags::{Audience, Flag};
use crate::services::flags;
use crate::services::markers::test_support::{credits_clip, disc_credits_clip};
use crate::test_support::{seed_show_episode, test_state};

fn frames(parts: &[(usize, FrameStats)]) -> Vec<FrameStats> {
    parts
        .iter()
        .flat_map(|&(n, f)| std::iter::repeat_n(f, n))
        .collect()
}

const SCENE: FrameStats = FrameStats {
    dark: 0.1,
    edges: 0.1,
};
const TEXT: FrameStats = FrameStats {
    dark: 0.9,
    edges: 0.1,
};

#[test]
fn a_roll_into_the_end_of_the_window_runs_to_the_end_of_the_file() {
    let tail = frames(&[(480, SCENE), (55, TEXT), (5, SCENE)]);

    assert_eq!(
        roll_ms(&tail, 2_460.0, 3_000_000),
        Some((2_940_000, 3_000_000))
    );
}

#[test]
fn a_roll_followed_by_a_scene_ends_where_the_scene_begins() {
    let tail = frames(&[(400, SCENE), (30, TEXT), (110, SCENE)]);

    assert_eq!(
        roll_ms(&tail, 1_000.0, 1_540_000),
        Some((1_400_000, 1_430_000))
    );
}

#[test]
fn a_dark_stretch_minutes_before_the_end_is_a_scene_and_not_the_credits() {
    let tail = frames(&[(150, SCENE), (40, TEXT), (350, SCENE)]);

    assert_eq!(roll_ms(&tail, 2_460.0, 3_000_000), None);
}

#[test]
fn a_roll_a_short_scene_follows_is_still_the_credits() {
    let tail = frames(&[(320, SCENE), (40, TEXT), (180, SCENE)]);

    assert_eq!(
        roll_ms(&tail, 2_460.0, 3_000_000),
        Some((2_780_000, 2_820_000))
    );
}

#[test]
fn a_picture_that_never_rolls_like_credits_has_none() {
    let tail = frames(&[(500, SCENE), (12, TEXT), (28, SCENE)]);

    assert_eq!(roll_ms(&tail, 0.0, 540_000), None);
}

#[test]
fn the_credits_of_an_episode_on_a_disc_are_seen_once_kv1_is_on() {
    let state = test_state();
    let dir = kroma_testing::temp_dir("picture-credits-disc");
    seed_show_episode(&state, "shw", "ep-1");
    let mut episode = crate::db::get_item(&state.db, "ep-1").unwrap().unwrap();
    episode.abs_path = Some(disc_credits_clip(dir.path(), 70).display().to_string());
    let ctx = JobContext::for_test(state);
    let found = || picture_credits(&Pool::new(&ctx, 1), &[&episode], &[Some(70_000)]);

    let by_ffmpeg = found();
    flags::choose(&ctx.state, Flag::Kv1, &Audience::Everyone);
    let by_kv1 = found();

    assert_eq!(by_ffmpeg, [None]);
    assert_eq!(by_kv1, [Some((45_000, 70_000))]);
}

#[test]
fn an_episode_in_doubt_is_read_from_its_picture_and_a_failed_scan_is_none() {
    let state = test_state();
    let dir = kroma_testing::temp_dir("picture-credits");
    seed_show_episode(&state, "shw", "ep-1");
    let mut rolled = crate::db::get_item(&state.db, "ep-1").unwrap().unwrap();
    rolled.abs_path = Some(credits_clip(dir.path(), 70).display().to_string());
    let mut gone = rolled.clone();
    gone.abs_path = Some(dir.path().join("gone.mkv").display().to_string());
    let ctx = JobContext::for_test(state);

    let got = picture_credits(
        &Pool::new(&ctx, 1),
        &[&rolled, &gone, &rolled],
        &[Some(70_000), Some(70_000), None],
    );

    assert_eq!(got, vec![Some((45_000, 70_000)), None, None]);
}

#[test]
fn a_roll_runs_to_the_end_of_the_file_when_hardly_anything_follows_it() {
    let end = |after: usize| {
        roll_ms(&frames(&[(100, TEXT), (after, SCENE)]), 0.0, 900_000).map(|(_, end)| end)
    };

    assert_eq!(end(RUNS_TO_END_S), Some(900_000));
    assert_eq!(end(RUNS_TO_END_S + 1), Some(100_000));
    assert_eq!(end(MAX_AFTER_ROLL_S), Some(100_000));
    assert_eq!(end(MAX_AFTER_ROLL_S + 1), None);
}
