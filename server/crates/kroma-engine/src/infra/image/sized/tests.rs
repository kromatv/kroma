use std::path::Path;

use super::super::test_support::{put_image, scoped_dir};
use super::*;

async fn cut_behind(data_dir: &Path, name: &str, width: u32) {
    make_sized_rendition_behind(data_dir, name, width)
        .expect("nothing else is cutting it")
        .await
        .expect("the cut ran to its end");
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
    forget_sized_rendition(dir.path(), "forgotten.webp", 400);
    let again = sized_rendition(dir.path(), "forgotten.webp", 400);

    assert_eq!(again, Some(SizedRendition::Unmade));
}

#[test]
fn a_missing_master_has_nothing_and_a_narrower_one_answers_itself() {
    let dir = scoped_dir();
    put_image(dir.path(), "narrow.webp", "300");

    let missing = sized_rendition(dir.path(), "gone.webp", 400);
    let narrow = sized_rendition(dir.path(), "narrow.webp", 400);

    assert_eq!(missing, None);
    assert_eq!(narrow, Some(SizedRendition::Master));
}

#[test]
fn a_webp_master_s_width_is_read_from_its_header() {
    let dir = scoped_dir();
    let master = put_image(dir.path(), "poster.webp", "");
    let w500 = "52494646fa0200005745425056503820ee0200005054009d012af401ee02";
    let header: Vec<u8> = (0..w500.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&w500[i..i + 2], 16).unwrap())
        .collect();
    std::fs::write(&master, header).unwrap();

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
