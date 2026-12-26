use super::super::images_dir;
use super::super::test_support::{put_image, scoped_dir};
use super::{begin, first_named_in, ANSWERS_AT_ONCE, PICTURES, PUBLIC_PREFIX, READING};

fn page(names: &[&str]) -> String {
    let cards: Vec<String> = names
        .iter()
        .map(|name| format!(r#"{{"posterUrl":"{PUBLIC_PREFIX}{name}"}}"#))
        .collect();
    format!("[{}]", cards.join(","))
}

#[test]
fn the_pictures_of_a_page_are_named_once_each_in_its_order() {
    let answer = page(&["b.webp", "a.webp", "b.webp", "logo.png"]);

    assert_eq!(first_named_in(&answer), ["b.webp", "a.webp", "logo.png"]);
}

#[test]
fn a_provider_s_picture_and_a_name_that_does_not_end_are_no_cached_picture() {
    let answer = page(&["tmdb/5160/w342/a.jpg", "", "../kroma.db"]);
    let cut_short = format!("{PUBLIC_PREFIX}half");

    assert!(first_named_in(&answer).is_empty());
    assert!(first_named_in(&cut_short).is_empty());
}

#[test]
fn a_long_page_names_its_first_pictures_only() {
    let names: Vec<String> = (0..PICTURES + 5).map(|n| format!("{n}.webp")).collect();
    let named: Vec<&str> = names.iter().map(String::as_str).collect();

    assert_eq!(first_named_in(&page(&named)), named[..PICTURES]);
}

#[tokio::test]
async fn a_page_is_read_unless_as_many_others_as_allowed_are_being_read() {
    let dir = scoped_dir();
    put_image(dir.path(), "poster.webp", "twelve bytes");
    let answer = page(&["poster.webp", "gone.webp"]);
    let others = READING.acquire_many(ANSWERS_AT_ONCE as u32).await.unwrap();

    let refused = begin(dir.path(), &answer).is_none();
    drop(others);
    let bytes = begin(dir.path(), &answer).unwrap().await.unwrap();

    assert!(refused);
    assert_eq!(bytes, 12);
}

#[tokio::test]
async fn an_answer_that_names_no_picture_starts_nothing() {
    let dir = scoped_dir();
    std::fs::create_dir_all(images_dir(dir.path())).unwrap();

    assert!(begin(dir.path(), r#"{"title":"Dune"}"#).is_none());
}
