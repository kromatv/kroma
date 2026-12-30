use super::*;
use crate::domain::flags::{Audience, Flag};
use crate::services::flags;
use crate::services::markers::test_support::{credits_clip, disc_credits_clip, scene_clip};
use crate::state::SharedState;
use crate::test_support::{seed_library, seed_movie, test_state};

fn film(state: &SharedState, at: &std::path::Path, duration_ms: u64) -> MediaItem {
    seed_library(state, "lib-movies", "movies");
    state
        .db
        .execute(
            &format!(
                "INSERT INTO items (id,kind,title,container,library,abs_path,duration_ms,added_at) \
                 VALUES ('f1','movie','A Film','mp4','lib-movies','{}',{duration_ms},'t')",
                at.display()
            ),
            [],
        )
        .unwrap();
    crate::db::get_item(&state.db, "f1").unwrap().unwrap()
}

fn detecting(mode: &str) -> JobContext {
    let state = test_state();
    state.settings.set_patch(
        &state.db,
        [("introDetection".to_string(), serde_json::json!(mode))].into(),
    );
    JobContext::for_test(state)
}

fn marker_of(ctx: &JobContext) -> Option<crate::model::Marker> {
    let conn = ctx.state.db.get().unwrap();
    crate::db::markers_for_item(&conn, "f1")
        .unwrap()
        .into_iter()
        .find(|m| m.kind == MarkerKind::Credits)
}

fn chapter(start_ms: u64, end_ms: u64, title: &str) -> Chapter {
    Chapter {
        start_ms,
        end_ms,
        title: Some(title.to_string()),
    }
}

#[test]
fn the_cut_names_the_titled_credits_and_lets_a_long_last_chapter_stand_in() {
    let titled = [
        chapter(0, 3_000_000, "Part 1"),
        chapter(3_000_000, 6_000_000, "Part 2"),
        chapter(6_000_000, 7_200_000, "End Credits"),
    ];
    let numbered = [
        chapter(0, 3_000_000, "Chapter 1"),
        chapter(3_000_000, 6_600_000, "Chapter 2"),
        chapter(6_600_000, 7_200_000, "Chapter 3"),
    ];

    let one = chapter_cut(&titled, 7_200_000);
    let two = chapter_cut(&numbered, 7_200_000);

    assert_eq!(one.starts, vec![0, 3_000_000, 6_000_000]);
    assert_eq!(one.titled, Some((6_000_000, 7_200_000)));
    assert_eq!(one.alone, one.titled);
    assert_eq!(two.titled, None);
    assert_eq!(two.alone, Some((6_600_000, 7_200_000)));
}

#[test]
fn the_credits_of_a_disc_are_found_once_kv1_is_on() {
    let ctx = detecting("fingerprint");
    let dir = kroma_testing::temp_dir("credits-by-kv1");
    let item = film(&ctx.state, &disc_credits_clip(dir.path(), 70), 70_000);
    let found = || detect_movie(&ctx, &item).unwrap();

    let by_ffmpeg = found();
    flags::choose(&ctx.state, Flag::Kv1, &Audience::Everyone);
    let by_kv1 = found();

    assert_eq!((by_ffmpeg, by_kv1), (false, true));
}

#[test]
fn detection_off_writes_nothing_and_an_unprobed_film_waits() {
    let state = test_state();
    seed_movie(&state, "m1");
    let item = crate::db::get_item(&state.db, "m1").unwrap().unwrap();
    state.settings.set_patch(
        &state.db,
        [("introDetection".to_string(), serde_json::json!("off"))].into(),
    );
    let ctx = JobContext::for_test(state);

    assert!(!detect_movie(&ctx, &item).unwrap());

    ctx.state.settings.set_patch(
        &ctx.state.db,
        [("introDetection".to_string(), serde_json::json!("chapters"))].into(),
    );
    assert!(!detect_movie(&ctx, &item).unwrap());
    let nowhere = MediaItem {
        abs_path: None,
        ..item
    };
    assert!(!detect_movie(&ctx, &nowhere).unwrap());
}

#[test]
fn the_picture_pass_writes_where_the_credits_it_found_begin() {
    let dir = kroma_testing::temp_dir("credits-film");
    let ctx = detecting("fingerprint");
    let item = film(&ctx.state, &credits_clip(dir.path(), 70), 70_000);

    assert!(detect_movie(&ctx, &item).unwrap());

    let marker = marker_of(&ctx).expect("a credits marker");
    assert_eq!(marker.start_ms, 0);
    assert_eq!(marker.end_ms, 70_000);
}

#[test]
fn a_film_no_length_was_kept_for_is_read_at_the_length_its_file_has() {
    let dir = kroma_testing::temp_dir("credits-length");
    let ctx = detecting("fingerprint");
    let item = film(&ctx.state, &credits_clip(dir.path(), 70), 0);

    let found = detect_movie(&ctx, &item).unwrap();

    assert_eq!(found, ctx.state.ffprobe.is_available());
}

#[test]
fn a_film_whose_picture_never_looks_like_credits_keeps_no_marker() {
    let dir = kroma_testing::temp_dir("credits-none");
    let ctx = detecting("fingerprint");
    let item = film(&ctx.state, &scene_clip(dir.path(), 70), 70_000);

    assert!(!detect_movie(&ctx, &item).unwrap());

    assert!(marker_of(&ctx).is_none());
}

#[test]
fn a_picture_scan_that_fails_leaves_the_pass_standing() {
    let ctx = detecting("fingerprint");
    let item = film(
        &ctx.state,
        std::path::Path::new("/nowhere/absent.mkv"),
        70_000,
    );

    assert!(!detect_movie(&ctx, &item).unwrap());

    assert!(marker_of(&ctx).is_none());
}

#[test]
fn the_chapter_cut_alone_never_pays_for_the_picture_scan() {
    let dir = kroma_testing::temp_dir("credits-chapters");
    let ctx = detecting("chapters");
    let item = film(&ctx.state, &credits_clip(dir.path(), 70), 70_000);

    assert!(!detect_movie(&ctx, &item).unwrap());

    assert!(marker_of(&ctx).is_none());
}

#[test]
fn a_film_whose_run_is_cancelled_keeps_no_marker_and_is_not_taken_for_done() {
    let dir = kroma_testing::temp_dir("credits-cancelled");
    let state = detecting("fingerprint").state.clone();
    let ctx = JobContext::cancelled_for_test(state);
    let item = film(&ctx.state, &credits_clip(dir.path(), 70), 70_000);

    let detected = detect_movie(&ctx, &item);

    assert_eq!(detected.unwrap_err().to_string(), "cancelled");
    assert!(marker_of(&ctx).is_none());
}
