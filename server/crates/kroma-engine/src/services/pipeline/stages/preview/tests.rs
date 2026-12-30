use std::path::Path;
use std::process::Command;

use kroma_testing::temp_dir;
use serde_json::json;

use super::*;
use crate::model::flags::Audience;
use crate::services::flags::choose;
use crate::test_support::{seed_movie, seed_show_episode, test_state};

const TWO_HOURS_MS: i64 = 7_200_000;

fn state_with_clips() -> SharedState {
    let state = test_state();
    turn(&state, true);
    state
}

fn turn(state: &SharedState, on: bool) {
    let audience = if on { Audience::Admins } else { Audience::Nobody };
    choose(state, Flag::PreviewClips, &audience);
}

fn lasts(state: &SharedState, item_id: &str, ms: i64) {
    state.sql(&format!(
        "UPDATE items SET duration_ms = {ms} WHERE id = '{item_id}'"
    ));
}

fn speaks(state: &SharedState, languages: &[&str]) {
    let tracks: Vec<_> = (0..)
        .zip(languages)
        .map(|(index, language)| json!({"index": index, "codec": "aac", "language": language}))
        .collect();
    let tracks = json!(tracks);
    state.sql(&format!(
        "UPDATE files SET probed = 1, duration_ms = 320000, audio_tracks = '{tracks}'"
    ));
}

fn listed(state: &SharedState) -> Vec<String> {
    let mut ids: Vec<String> = enumerate(state)
        .unwrap()
        .into_iter()
        .map(|(id, _)| id)
        .collect();
    ids.sort();
    ids
}

fn film(at: &Path) {
    let made = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(kroma_media::input::generated(
            "testsrc=size=160x90:rate=12:duration=320",
        ))
        .args(kroma_media::input::generated("sine=duration=320"))
        .args(["-map", "0", "-map", "1", "-map", "1", "-c:a", "aac"])
        .args(["-c:v", "libx264", "-preset", "ultrafast", "-g", "24"])
        .arg(at)
        .status()
        .expect("run ffmpeg");
    assert!(made.success());
}

#[test]
fn a_series_has_the_clip_of_its_opening_episode_and_no_other() {
    let state = state_with_clips();
    seed_show_episode(&state, "s1", "opening");
    state.sql(&format!(
        "INSERT INTO items (id,kind,title,container,library,show_id,season,episode,abs_path,added_at) \
         VALUES ('next','episode','Ep','mkv','lib-shows','s1',1,2,'/media/next.mkv','t'); \
         UPDATE items SET duration_ms = {TWO_HOURS_MS}"
    ));

    assert_eq!(listed(&state), ["opening"]);
}

#[test]
fn a_film_too_short_or_of_unknown_length_is_not_a_subject() {
    let state = state_with_clips();
    for id in ["long", "short", "unknown"] {
        seed_movie(&state, id);
    }
    lasts(&state, "long", TWO_HOURS_MS);
    lasts(&state, "short", 60_000);

    assert_eq!(listed(&state), ["long"]);
}

#[test]
fn a_title_has_a_clip_whatever_its_age_rating() {
    let state = state_with_clips();
    for (id, rating) in [("adult", "18"), ("teen", "16"), ("unrated", "")] {
        seed_movie(&state, id);
        lasts(&state, id, TWO_HOURS_MS);
        state.sql(&format!(
            "UPDATE items SET metadata = '{{\"ratings\":{{\"FR\":\"{rating}\"}}}}' WHERE id = '{id}'"
        ));
    }

    assert_eq!(listed(&state), ["adult", "teen", "unrated"]);
}

#[test]
fn a_film_is_signed_anew_with_its_file_the_encoders_or_the_clips_and_one_out_of_reach_is_not() {
    let out_of_reach = crate::db::pipeline::UNREADABLE_SIG.to_string();

    let signed = signature("10:20".into());

    assert_eq!(signed, format!("10:20:{}:{EDITION}", Format::offered().len()));
    assert_eq!(signature(out_of_reach.clone()), out_of_reach);
}

#[test]
fn a_film_gets_its_clips_once_and_new_ones_when_its_file_changes() {
    let dir = temp_dir("preview-stage");
    let at = dir.path().join("film.mp4");
    film(&at);
    let state = state_with_clips();
    seed_movie(&state, "m1");
    state.sql(&format!("UPDATE items SET abs_path = '{}'", at.display()));
    state.sql(&format!("UPDATE files SET abs_path = '{}'", at.display()));
    speaks(&state, &["eng", "fre"]);
    let ctx = JobContext::for_test(state.clone());

    process(&ctx, "m1").unwrap();

    let formats = Format::offered().iter();
    let clips: Vec<_> = formats.map(|format| state.previews().file("m1", *format)).collect();
    assert!(!clips.is_empty() && clips.iter().all(|clip| clip.exists()));
    let item = crate::db::get_item(&state.db, "m1").unwrap().unwrap();
    let heard = ["en", "fr"].map(|language| state.previews().sound(&item, Some(language)).unwrap());
    assert!(heard[0] != heard[1] && heard.iter().all(|sound| sound.exists()));
    clips
        .iter()
        .for_each(|clip| std::fs::write(clip, b"kept").unwrap());
    process(&ctx, "m1").unwrap();
    assert_eq!(std::fs::read(&clips[0]).unwrap(), b"kept");
    state.previews().invalidate("m1");
    process(&ctx, "m1").unwrap();
    assert_ne!(std::fs::read(&clips[0]).unwrap(), b"kept");
}

#[test]
fn a_step_called_off_by_a_viewer_starts_again_and_one_called_off_by_the_job_does_not() {
    let ctx = JobContext::for_test(state_with_clips());
    let tries = std::cell::Cell::new(0);

    let done = left_alone(&ctx, |_| {
        tries.set(tries.get() + 1);
        match tries.get() {
            1 => Err(Broken::Cancelled),
            _ => Ok("made"),
        }
    });

    assert_eq!((done, tries.get()), (Ok("made"), 2));
    let failed: Result<(), _> = left_alone(&ctx, |_| Err(Broken::Failed("no".into())));
    assert_eq!(failed, Err(Broken::Failed("no".into())));
}

#[test]
fn a_step_is_told_to_stop_as_soon_as_someone_browses() {
    let state = state_with_clips();
    let ctx = JobContext::for_test(state.clone());

    let told = left_alone(&ctx, |stop| {
        let before = stop();
        state.presence.seen(now_ms());
        Ok((before, stop()))
    });

    assert_eq!(told, Ok((false, true)));
}

#[test]
fn a_title_that_vanished_or_lost_its_pictures_or_its_file_says_so() {
    let state = state_with_clips();
    seed_movie(&state, "m1");
    let film = crate::db::get_item(&state.db, "m1").unwrap().unwrap();
    let scrub_bar = &state.storyboard.files(&film)[0];
    std::fs::create_dir_all(scrub_bar.parent().unwrap()).unwrap();
    std::fs::write(scrub_bar, b"{}").unwrap();
    let ctx = JobContext::for_test(state.clone());
    let refused = |id| process(&ctx, id).unwrap_err().to_string();

    let vanished = refused("ghost");
    let no_pictures = refused("m1");
    state.sql("DELETE FROM files; UPDATE items SET abs_path = NULL");
    let no_file = refused("m1");

    assert_eq!(vanished, "item ghost no longer exists");
    assert_eq!(no_pictures, "no scrub-bar pictures");
    assert_eq!(no_file, "no media file");
}

#[test]
fn turned_off_no_title_is_a_subject_and_the_clips_already_made_stay() {
    let state = state_with_clips();
    seed_movie(&state, "m1");
    lasts(&state, "m1", TWO_HOURS_MS);
    let clip = state.previews().file("m1", Format::H264);
    std::fs::create_dir_all(clip.parent().unwrap()).unwrap();
    std::fs::write(&clip, b"clip").unwrap();
    let before = listed(&state);

    turn(&state, false);

    assert_eq!((before.len(), listed(&state).len()), (1, 0));
    assert!(clip.exists());
}

#[test]
fn turning_the_clips_off_stops_the_one_under_way_and_starts_no_other() {
    let state = state_with_clips();
    seed_movie(&state, "m1");
    let ctx = JobContext::for_test(state.clone());

    let under_way: Result<(), _> = left_alone(&ctx, |stop| {
        turn(&state, false);
        assert!(stop());
        Err(Broken::Cancelled)
    });

    assert_eq!(under_way, Err(Broken::Cancelled));
    let refused = process(&ctx, "m1").unwrap_err();
    assert!(refused.to_string().contains("turned off"), "{refused}");
}
