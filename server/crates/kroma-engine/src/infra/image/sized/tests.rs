use std::path::Path;

use super::super::test_support::{cut_behind, put_image, scoped_dir};
use super::*;

const W500: &str = "52494646fa0200005745425056503820ee0200005054009d012af401ee02";
const LOGO_321_WIDE: &str = "5249464626000000574542505650384c1a0000002f400104100750815408";

fn put_poster_500_wide(data_dir: &Path, name: &str) -> Vec<u8> {
    put_webp(data_dir, name, W500)
}

fn put_webp(data_dir: &Path, name: &str, header: &str) -> Vec<u8> {
    let header: Vec<u8> = (0..header.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&header[i..i + 2], 16).unwrap())
        .collect();
    std::fs::write(put_image(data_dir, name, ""), &header).unwrap();
    header
}

fn made_at(data_dir: &Path, name: &str, width: u32) -> (PathBuf, &'static str, String) {
    let Some(SizedRendition::Made(path, content_type)) = sized_rendition(data_dir, name, width)
    else {
        panic!("{name} has no rendition at {width}");
    };
    let written = std::fs::read_to_string(&path).unwrap();
    (path, content_type, written)
}

#[tokio::test]
async fn a_width_nothing_cut_yet_is_unmade_until_it_is_cut_behind_as_a_webp() {
    let dir = scoped_dir();
    put_image(dir.path(), "wide.webp", "900");

    let before = sized_rendition(dir.path(), "wide.webp", 400);
    cut_behind(dir.path(), "wide.webp", 400).await;
    let (_, content_type, written) = made_at(dir.path(), "wide.webp", 400);

    assert_eq!(before, Some(SizedRendition::Unmade));
    assert_eq!(content_type, "image/webp");
    assert!(written.contains("-resize 400 0"));
}

#[tokio::test]
async fn a_rendition_once_cut_is_answered_without_looking_at_the_disk() {
    let dir = scoped_dir();
    let master = put_image(dir.path(), "held.webp", "900");
    cut_behind(dir.path(), "held.webp", 400).await;
    let (path, _, _) = made_at(dir.path(), "held.webp", 400);

    std::fs::remove_file(&master).unwrap();
    let held = sized_rendition(dir.path(), "held.webp", 400);

    assert_eq!(held, Some(SizedRendition::Made(path, "image/webp")));
}

#[test]
fn a_rendition_already_on_disk_is_answered_without_cutting_it() {
    let dir = scoped_dir();
    put_image(dir.path(), "kept.webp", "900");
    put_image(dir.path(), "kept.webp.w400.jpg", "kept");

    let (_, content_type, written) = made_at(dir.path(), "kept.webp", 400);

    assert_eq!((content_type, written.as_str()), ("image/jpeg", "kept"));
}

#[tokio::test]
async fn a_cut_with_its_rendition_on_the_disk_or_its_master_gone_encodes_nothing() {
    let dir = scoped_dir();
    put_image(dir.path(), "there.webp", "900");
    let kept = put_image(dir.path(), "there.webp.w400.jpg", "kept");

    cut_behind(dir.path(), "there.webp", 400).await;
    cut_behind(dir.path(), "gone.webp", 400).await;

    let held = |name| held_sized_rendition(dir.path(), name, 400);
    assert_eq!(
        held("there.webp"),
        Some(SizedRendition::Made(kept, "image/jpeg"))
    );
    assert_eq!(held("gone.webp"), None);
}

#[tokio::test]
async fn one_name_at_one_width_is_cut_by_one_task_at_a_time() {
    let dir = scoped_dir();
    put_image(dir.path(), "once.webp", "900");

    let first = make_sized_rendition_behind(dir.path(), "once.webp", 400);
    let second = make_sized_rendition_behind(dir.path(), "once.webp", 400);
    let third = make_sized_rendition_behind(dir.path(), "once.webp", 400);
    let other_width = make_sized_rendition_behind(dir.path(), "once.webp", 240);
    first.unwrap().await.unwrap();
    other_width.unwrap().await.unwrap();
    let after = make_sized_rendition_behind(dir.path(), "once.webp", 400);

    assert!(second.is_none() && third.is_none());
    assert!(after.is_some());
}

#[tokio::test]
async fn a_forgotten_rendition_is_looked_for_again() {
    let dir = scoped_dir();
    put_image(dir.path(), "forgotten.webp", "900");
    cut_behind(dir.path(), "forgotten.webp", 400).await;
    let (path, _, _) = made_at(dir.path(), "forgotten.webp", 400);

    std::fs::remove_file(&path).unwrap();
    forget_sized_rendition(dir.path(), "forgotten.webp", 400)
        .await
        .unwrap();
    let again = sized_rendition(dir.path(), "forgotten.webp", 400);

    assert_eq!(again, Some(SizedRendition::Unmade));
}

#[test]
fn a_missing_master_has_nothing_and_a_narrower_one_answers_itself() {
    let dir = scoped_dir();
    put_image(dir.path(), "narrow.webp", "300");

    let sized = |name, width| sized_rendition(dir.path(), name, width);

    assert_eq!(sized("gone.webp", 400), None);
    assert_eq!(sized("narrow.webp", 300), Some(SizedRendition::Master));
    assert_eq!(sized("narrow.webp", 299), Some(SizedRendition::Unmade));
}

#[test]
fn a_webp_master_s_width_is_read_from_its_header() {
    let dir = scoped_dir();
    put_poster_500_wide(dir.path(), "poster.webp");

    let sized = sized_rendition(dir.path(), "poster.webp", 780);

    assert_eq!(sized, Some(SizedRendition::Master));
}

#[tokio::test]
async fn a_rendition_is_cut_to_jpeg_when_cwebp_fails() {
    let dir = scoped_dir();
    put_image(dir.path(), "cwebp-fails.webp", "900");

    cut_behind(dir.path(), "cwebp-fails.webp", 400).await;
    let (_, content_type, written) = made_at(dir.path(), "cwebp-fails.webp", 400);

    assert_eq!(content_type, "image/jpeg");
    assert!(written.contains("min(iw,400)"));
}

#[tokio::test]
async fn a_logo_with_transparency_answers_itself_when_only_a_jpeg_can_be_cut() {
    let dir = scoped_dir();
    put_webp(dir.path(), "cwebp-fails-logo.webp", LOGO_321_WIDE);

    cut_behind(dir.path(), "cwebp-fails-logo.webp", 240).await;
    let sized = sized_rendition(dir.path(), "cwebp-fails-logo.webp", 240);

    assert_eq!(sized, Some(SizedRendition::Master));
    assert!(!sized_path(
        &images_dir(dir.path()).join("cwebp-fails-logo.webp"),
        240,
        "jpg"
    )
    .exists());
}

#[tokio::test]
async fn a_master_neither_encoder_can_cut_answers_the_width_itself() {
    let dir = scoped_dir();
    put_image(dir.path(), "cwebp-fails-ffmpeg-fails.webp", "900");

    cut_behind(dir.path(), "cwebp-fails-ffmpeg-fails.webp", 400).await;
    let sized = sized_rendition(dir.path(), "cwebp-fails-ffmpeg-fails.webp", 400);

    assert_eq!(sized, Some(SizedRendition::Master));
}

#[tokio::test]
async fn renditions_cut_before_a_start_are_held_from_one_listing_of_the_folder() {
    let dir = scoped_dir();
    let jpeg = put_image(dir.path(), "listed.webp.w160.jpg", "jpeg");
    put_image(dir.path(), "listed.webp.w320.jpg", "jpeg");
    let webp = put_image(dir.path(), "listed.webp.w320.webp", "webp");
    put_image(dir.path(), "listed.webp.jpg", "tile");
    put_image(dir.path(), "listed.webp.card.png", "card");
    put_image(dir.path(), "listed.webp.w480.jpg.7.1.tmp.jpg", "half");

    hold_cut_renditions(dir.path().to_path_buf()).await.unwrap();
    let held = |width| held_sized_rendition(dir.path(), "listed.webp", width);

    assert_eq!(held(160), Some(SizedRendition::Made(jpeg, "image/jpeg")));
    assert_eq!(held(320), Some(SizedRendition::Made(webp, "image/webp")));
    assert_eq!(held(480), None);
}

#[tokio::test]
async fn a_folder_that_is_not_there_holds_nothing() {
    let dir = scoped_dir();

    hold_cut_renditions(dir.path().join("nowhere"))
        .await
        .unwrap();

    assert_eq!(held_sized_rendition(dir.path(), "listed.webp", 160), None);
}

#[test]
fn a_width_never_asked_for_is_not_held() {
    let dir = scoped_dir();
    put_image(dir.path(), "asked.webp", "900");

    let before = held_sized_rendition(dir.path(), "asked.webp", 400);
    put_image(dir.path(), "asked.webp.w400.jpg", "cut");
    sized_rendition(dir.path(), "asked.webp", 400);
    let after = held_sized_rendition(dir.path(), "asked.webp", 400);

    assert_eq!(before, None);
    assert!(matches!(after, Some(SizedRendition::Made(_, "image/jpeg"))));
}

#[tokio::test]
async fn a_master_answers_from_one_read_once_every_rendition_is_held() {
    let dir = scoped_dir();
    let poster = put_poster_500_wide(dir.path(), "poster.webp");
    let at = |width| master_at(dir.path(), "poster.webp", width);

    let before = at(320);
    hold_cut_renditions(dir.path().to_path_buf()).await.unwrap();

    assert_eq!(before, None);
    assert_eq!(at(320), Some((poster.clone(), SizedRendition::Unmade)));
    assert_eq!(at(500), Some((poster, SizedRendition::Master)));
    assert_eq!(
        held_sized_rendition(dir.path(), "poster.webp", 500),
        Some(SizedRendition::Master)
    );
}

#[tokio::test]
async fn a_master_missing_or_with_no_webp_header_does_not_answer() {
    let dir = scoped_dir();
    put_image(dir.path(), "odd.webp", "900");
    hold_cut_renditions(dir.path().to_path_buf()).await.unwrap();

    assert_eq!(master_at(dir.path(), "gone.webp", 320), None);
    assert_eq!(master_at(dir.path(), "odd.webp", 320), None);
}

#[test]
fn the_files_of_a_picture_are_its_renditions_and_the_master_where_it_answers() {
    let dir = scoped_dir();
    let poster = images_dir(dir.path()).join("poster.webp");
    put_poster_500_wide(dir.path(), "poster.webp");
    let jpeg = put_image(dir.path(), "poster.webp.w320.jpg", "cut");
    let files = || held_files(dir.path(), "poster.webp");

    let nothing_held = files();
    for width in [320, 780, 960] {
        sized_rendition(dir.path(), "poster.webp", width);
    }

    assert_eq!(nothing_held, std::slice::from_ref(&poster));
    assert_eq!(files(), [jpeg, poster]);
}

#[tokio::test]
async fn a_rendition_just_cut_and_a_small_master_are_read_from_their_copies() {
    let dir = scoped_dir();
    let poster = put_poster_500_wide(dir.path(), "poster.webp");
    let master = images_dir(dir.path()).join("poster.webp");
    put_image(dir.path(), "wide.webp", "900");
    cut_behind(dir.path(), "wide.webp", 400).await;
    let (cut, _, written) = made_at(dir.path(), "wide.webp", 400);
    put_beside_others(dir.path(), &master);
    hold_cut_renditions(dir.path().to_path_buf()).await.unwrap();

    std::fs::remove_file(&cut).unwrap();
    std::fs::remove_file(master).unwrap();

    assert_eq!(read_picture(dir.path(), &cut).unwrap(), written.as_bytes());
    assert_eq!(
        master_at(dir.path(), "poster.webp", 320),
        Some((poster, SizedRendition::Unmade))
    );
}
