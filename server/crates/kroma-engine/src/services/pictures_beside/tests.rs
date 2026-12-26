use std::path::{Path, PathBuf};
use std::time::Duration;

use tokio::time::Instant;

use super::{left_over, put_side_by_side, AFTER_START, AT_ONCE, REST};
use crate::infra::image::{drop_copies, images_dir, read_picture, sized_rendition};
use crate::state::SharedState;
use crate::test_support::test_state;

fn put(state: &SharedState, name: &str) -> PathBuf {
    let images = images_dir(&state.config.data_dir);
    std::fs::create_dir_all(&images).unwrap();
    std::fs::write(images.join(name), name).unwrap();
    images.join(name)
}

fn cut(state: &SharedState, name: &str) -> PathBuf {
    put(state, name);
    let rendition = put(state, &format!("{name}.w320.jpg"));
    sized_rendition(&state.config.data_dir, name, 320).unwrap();
    drop_copies(&state.config.data_dir);
    rendition
}

fn film_naming(state: &SharedState, names: &[String]) {
    let paths: Vec<String> = names
        .iter()
        .map(|name| format!("/api/images/{name}"))
        .collect();
    let metadata = serde_json::to_string(&paths).unwrap();
    state
        .db
        .execute(
            "INSERT INTO translations (subject_kind,subject_id,lang,source,data,updated_at) \
             VALUES ('item','m1','en','tmdb',?1,1)",
            [metadata],
        )
        .unwrap();
}

fn read_with_no_file(data_dir: &Path, path: &Path) -> Option<Vec<u8>> {
    std::fs::remove_file(path).unwrap();
    read_picture(data_dir, path).ok()
}

#[test]
fn the_pictures_a_title_names_come_first_in_its_order_then_the_ones_no_title_names() {
    let state = test_state();
    let unnamed = cut(&state, "an-old-poster.webp");
    let poster = cut(&state, "poster.webp");
    let portrait = put(&state, "portrait.webp");
    film_naming(&state, &["poster.webp".into(), "portrait.webp".into()]);

    assert_eq!(left_over(&state), [poster, portrait, unnamed]);
}

#[test]
fn the_pictures_downloaded_for_other_pages_come_last() {
    let state = test_state();
    let rendition = cut(&state, "poster.webp");
    std::fs::create_dir_all(images_dir(&state.config.data_dir).join("tmdb")).unwrap();
    let portrait = put(&state, "tmdb/w342-aBc123.jpg");

    assert_eq!(left_over(&state), [rendition, portrait]);
}

#[test]
fn a_database_that_does_not_answer_leaves_the_pictures_cut_before() {
    let state = test_state();
    let rendition = cut(&state, "poster.webp");
    state.db.execute("DROP TABLE translations", []).unwrap();

    assert_eq!(left_over(&state), [rendition]);
}

#[tokio::test(start_paused = true)]
async fn the_library_is_put_side_by_side_a_few_at_a_time_once_the_disks_are_quiet() {
    let state = test_state();
    let names: Vec<String> = (0..=AT_ONCE).map(|n| format!("{n}.webp")).collect();
    let paths: Vec<PathBuf> = names.iter().map(|name| put(&state, name)).collect();
    film_naming(&state, &names);

    let started = Instant::now();
    put_side_by_side(&state).await.unwrap();
    let took = started.elapsed();

    assert!(left_over(&state).is_empty());
    assert!(
        (AFTER_START + REST * 2..AFTER_START + REST * 3).contains(&took),
        "{took:?}"
    );
    assert!(AFTER_START > Duration::from_secs(60));
    let last = read_with_no_file(&state.config.data_dir, &paths[AT_ONCE]);
    assert_eq!(last.unwrap(), names[AT_ONCE].as_bytes());
}
