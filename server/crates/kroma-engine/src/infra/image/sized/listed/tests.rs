use std::os::unix::fs::MetadataExt;

use super::super::super::test_support::{cut_behind, put_image, scoped_dir};
use super::super::held::HELD;
use super::super::{
    forget_sized_rendition, held_sized_rendition, hold_cut_renditions, keep_master_behind,
    sized_rendition,
};
use super::*;

async fn start(data_dir: &Path) {
    hold_cut_renditions(data_dir.to_path_buf())
        .await
        .expect("the start ran to its end");
}

async fn start_again(data_dir: &Path) {
    let images = images_dir(data_dir);
    locked(&HELD).retain(|(src, _), _| !src.starts_with(&images));
    start(data_dir).await;
}

fn listed(data_dir: &Path) -> Vec<String> {
    let list = std::fs::read_to_string(list_path(data_dir)).expect("a list was written");
    let mut lines: Vec<String> = list.lines().map(str::to_owned).collect();
    lines.sort();
    lines
}

fn made(data_dir: &Path, name: &str, content_type: &'static str) -> SizedRendition {
    SizedRendition::Made(images_dir(data_dir).join(name), content_type)
}

#[tokio::test]
async fn a_start_with_no_list_reads_the_folder_and_lists_what_it_holds() {
    let dir = scoped_dir();
    put_image(dir.path(), "first.webp", "900");
    put_image(dir.path(), "first.webp.w160.jpg", "jpeg");
    put_image(dir.path(), "first.webp.w320.webp", "webp");

    sized_rendition(dir.path(), "first.webp", 160);
    let before = list_path(dir.path()).exists();
    start(dir.path()).await;

    assert!(!before);
    assert_eq!(
        listed(dir.path()),
        ["first.webp 160 jpg", "first.webp 320 webp"]
    );
}

#[tokio::test]
async fn a_start_with_a_list_holds_what_it_lists_without_reading_the_folder() {
    let dir = scoped_dir();
    put_image(dir.path(), "kept.webp.w320.jpg", "not listed");
    std::fs::write(
        list_path(dir.path()),
        "kept.webp 160 jpg\nkept.webp 480 master\n",
    )
    .unwrap();

    start(dir.path()).await;
    let held = |width| held_sized_rendition(dir.path(), "kept.webp", width);

    let jpeg = made(dir.path(), "kept.webp.w160.jpg", "image/jpeg");
    assert_eq!(held(160), Some(jpeg));
    assert_eq!(held(480), Some(SizedRendition::Master));
    assert_eq!(held(320), None);
}

#[tokio::test]
async fn a_width_a_master_answers_is_held_at_once_and_listed_behind() {
    let dir = scoped_dir();
    let master = put_image(dir.path(), "behind.webp", "300");
    start(dir.path()).await;

    let listing = keep_master_behind(dir.path(), (master, 780));
    let held = held_sized_rendition(dir.path(), "behind.webp", 780);
    listing.await.unwrap();

    assert_eq!(held, Some(SizedRendition::Master));
    assert_eq!(listed(dir.path()), ["behind.webp 780 master"]);
}

#[tokio::test]
async fn renditions_cut_and_widths_a_master_answers_are_held_again_after_a_start() {
    let dir = scoped_dir();
    put_image(dir.path(), "again.webp", "900");
    put_image(dir.path(), "narrow.webp", "300");
    start(dir.path()).await;

    cut_behind(dir.path(), "again.webp", 400).await;
    sized_rendition(dir.path(), "narrow.webp", 400);
    start_again(dir.path()).await;

    let webp = made(dir.path(), "again.webp.w400.webp", "image/webp");
    assert_eq!(
        held_sized_rendition(dir.path(), "again.webp", 400),
        Some(webp)
    );
    assert_eq!(
        held_sized_rendition(dir.path(), "narrow.webp", 400),
        Some(SizedRendition::Master)
    );
}

#[tokio::test]
async fn a_rendition_forgotten_since_the_last_start_is_not_held_again() {
    let dir = scoped_dir();
    put_image(dir.path(), "struck.webp", "900");
    start(dir.path()).await;
    cut_behind(dir.path(), "struck.webp", 400).await;

    forget_sized_rendition(dir.path(), "struck.webp", 400)
        .await
        .unwrap();
    start_again(dir.path()).await;

    assert_eq!(held_sized_rendition(dir.path(), "struck.webp", 400), None);
    assert!(listed(dir.path()).is_empty());
}

#[tokio::test]
async fn a_width_no_encoder_could_cut_is_tried_again_after_a_start() {
    let dir = scoped_dir();
    put_image(dir.path(), "cwebp-fails-ffmpeg-fails.webp", "900");
    start(dir.path()).await;

    cut_behind(dir.path(), "cwebp-fails-ffmpeg-fails.webp", 400).await;
    let before = held_sized_rendition(dir.path(), "cwebp-fails-ffmpeg-fails.webp", 400);
    start_again(dir.path()).await;
    let after = held_sized_rendition(dir.path(), "cwebp-fails-ffmpeg-fails.webp", 400);

    assert_eq!((before, after), (Some(SizedRendition::Master), None));
}

#[tokio::test]
async fn a_list_with_lines_to_drop_is_written_again_with_only_what_it_holds() {
    let dir = scoped_dir();
    std::fs::create_dir_all(images_dir(dir.path())).unwrap();
    let lines = [
        "a.webp 160 jpg",
        "a.webp 160 webp",
        "b.webp 320 jpg",
        "b.webp 320 gone",
        "nonsense",
        "c.webp wide jpg",
        "c.webp 240 png",
    ];
    std::fs::write(list_path(dir.path()), lines.join("\n")).unwrap();

    start(dir.path()).await;

    let webp = made(dir.path(), "a.webp.w160.webp", "image/webp");
    assert_eq!(held_sized_rendition(dir.path(), "a.webp", 160), Some(webp));
    assert_eq!(listed(dir.path()), ["a.webp 160 webp"]);
}

#[tokio::test]
async fn a_list_with_nothing_to_drop_is_left_as_it_is() {
    let dir = scoped_dir();
    std::fs::create_dir_all(images_dir(dir.path())).unwrap();
    std::fs::write(list_path(dir.path()), "d.webp 160 jpg\n").unwrap();
    let before = std::fs::metadata(list_path(dir.path())).unwrap().ino();

    start(dir.path()).await;
    let after = std::fs::metadata(list_path(dir.path())).unwrap().ino();

    assert_eq!(before, after);
}

#[tokio::test]
async fn a_start_before_any_image_lists_nothing_so_the_next_start_reads_the_folder() {
    let dir = scoped_dir();

    start(dir.path()).await;
    let before = list_path(dir.path()).exists();
    put_image(dir.path(), "late.webp.w240.jpg", "jpeg");
    start_again(dir.path()).await;

    let jpeg = made(dir.path(), "late.webp.w240.jpg", "image/jpeg");
    assert!(!before);
    assert_eq!(
        held_sized_rendition(dir.path(), "late.webp", 240),
        Some(jpeg)
    );
}

#[test]
fn a_width_nothing_answers_yet_is_never_listed() {
    let key = (Path::new("/data/images/e.webp").to_path_buf(), 160);

    let unmade = line(&key, Some(&SizedRendition::Unmade));

    assert_eq!(unmade, None);
}
