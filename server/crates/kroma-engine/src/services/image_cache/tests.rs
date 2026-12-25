use std::path::Path;
use std::sync::Arc;

use super::{FRESH_FOR_MS, ImageCache, LAST_MEASURE, uploaded_pictures};
use crate::db::{self, art_chosen};
use crate::infra::folder_usage::FolderUsage;
use crate::infra::image::images_dir;

fn add_picture(data_dir: &Path, name: &str, bytes: &[u8]) {
    let images = images_dir(data_dir);
    std::fs::create_dir_all(&images).unwrap();
    std::fs::write(images.join(name), bytes).unwrap();
}

fn measured_ago(data_dir: &Path, files: u64, ago_ms: i64) {
    let at_ms = kroma_primitives::now_ms() - ago_ms;
    let kept = serde_json::json!({ "usage": { "files": files, "bytes": 1 }, "at_ms": at_ms });
    std::fs::write(data_dir.join(LAST_MEASURE), kept.to_string()).unwrap();
}

#[test]
fn a_measure_counts_the_files_and_adds_their_sizes() {
    let dir = kroma_testing::temp_dir("image-cache-measure");
    add_picture(dir.path(), "a.webp", b"abc");
    add_picture(dir.path(), "b.webp", b"hello");

    let usage = ImageCache::new(dir.path()).measure();

    assert_eq!(usage, FolderUsage { files: 2, bytes: 8 });
}

#[tokio::test]
async fn the_first_ask_answers_nothing_rather_than_wait() {
    let dir = kroma_testing::temp_dir("image-cache-first");
    add_picture(dir.path(), "a.webp", b"abc");
    let cache = Arc::new(ImageCache::new(dir.path()));

    assert_eq!(cache.usage(), None);
}

#[tokio::test]
async fn an_ask_while_a_measure_runs_starts_no_other() {
    let dir = kroma_testing::temp_dir("image-cache-one");
    let cache = Arc::new(ImageCache::new(dir.path()));

    let unfinished = cache.last();
    let running = cache.measure_behind();
    let second = cache.measure_behind();
    drop(unfinished);

    assert!(running.is_some());
    assert!(second.is_none());
}

#[tokio::test]
async fn a_measure_behind_an_ask_is_what_the_next_one_answers() {
    let dir = kroma_testing::temp_dir("image-cache-behind");
    add_picture(dir.path(), "a.webp", b"abc");
    let cache = Arc::new(ImageCache::new(dir.path()));

    cache.measure_behind().unwrap().await.unwrap();

    assert_eq!(cache.usage(), Some(FolderUsage { files: 1, bytes: 3 }));
    assert!(cache.measure_behind().is_some());
}

#[tokio::test]
async fn a_measure_outlives_the_server_that_took_it() {
    let dir = kroma_testing::temp_dir("image-cache-kept");
    add_picture(dir.path(), "a.webp", b"abc");
    ImageCache::new(dir.path()).measure();

    let next_start = Arc::new(ImageCache::new(dir.path()));

    assert_eq!(next_start.usage(), Some(FolderUsage { files: 1, bytes: 3 }));
}

#[tokio::test]
async fn a_recent_measure_is_not_taken_again() {
    let dir = kroma_testing::temp_dir("image-cache-recent");
    measured_ago(dir.path(), 9, FRESH_FOR_MS - 60_000);
    let cache = Arc::new(ImageCache::new(dir.path()));

    let answered = cache.usage().unwrap();

    assert_eq!(answered.files, 9);
    assert!(!cache.measuring.load(std::sync::atomic::Ordering::Acquire));
}

#[tokio::test]
async fn an_old_measure_still_answers_and_is_taken_again_behind() {
    let dir = kroma_testing::temp_dir("image-cache-old");
    measured_ago(dir.path(), 9, FRESH_FOR_MS);
    let cache = Arc::new(ImageCache::new(dir.path()));

    let answered = cache.usage().unwrap();
    while cache.usage().unwrap().files == 9 {
        tokio::task::yield_now().await;
    }

    assert_eq!(answered.files, 9);
    assert_eq!(cache.usage().unwrap().files, 0);
}

#[test]
fn an_avatar_a_notifications_picture_and_a_chosen_one_are_uploads() {
    let pool = db::testing::temp_pool("image-cache-uploads");
    let user = db::create_user(&pool, "a@b.c", "A", "h", &[]).unwrap();
    db::set_user_avatar(&pool, &user.id, Some("/api/images/me.webp?v=2")).unwrap();
    pool.execute(
        "INSERT INTO notifications \
         (id, user_id, category, event, title_key, body_key, image_url, created_at) \
         VALUES ('n1', ?1, 'admin', 'note', 't', 'b', '/api/images/notif-a.webp', 1)",
        [&user.id],
    )
    .unwrap();
    let slot = art_chosen::Slot {
        kind: "item",
        id: "m1",
        role: "poster",
    };
    art_chosen::choose(&pool, slot, "/api/images/chosen-a.webp").unwrap();

    let mut names: Vec<String> = uploaded_pictures(&pool).unwrap().into_iter().collect();
    names.sort();

    assert_eq!(names, ["chosen-a.webp", "me.webp", "notif-a.webp"]);
}
