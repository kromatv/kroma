use std::path::PathBuf;

use tempfile::TempDir;

use super::{logo, logo_on, whole, Ground};
use crate::infra::image::{images_dir, read_picture};

fn with_a_black_logo() -> (TempDir, PathBuf) {
    let data = tempfile::tempdir().expect("a folder");
    let images = images_dir(data.path());
    std::fs::create_dir_all(&images).expect("the pictures");
    std::fs::write(images.join("heat.png"), logo(&[(whole(), [0, 0, 0])])).expect("a logo");
    (data, images)
}

#[test]
fn a_logo_is_drawn_once_for_each_page_and_then_read() {
    let (data, images) = with_a_black_logo();
    let on = |ground| logo_on(data.path(), "heat.png", ground);

    let first = [Ground::Dark, Ground::Light].map(on);
    std::fs::remove_file(images.join("heat.png")).expect("the logo goes");
    let again = [Ground::Dark, Ground::Light].map(on);
    let left =
        ["heat.png.dark1", "heat.png.light1"].map(|kept| std::fs::read(images.join(kept)).ok());

    assert!(first[0].is_some() && first[1].is_none());
    assert_eq!(again, first);
    assert_eq!(left, [first[0].clone(), Some(b"as it is".to_vec())]);
}

#[test]
fn a_drawing_lies_with_the_small_pictures_too() {
    let (data, images) = with_a_black_logo();
    let drawn = logo_on(data.path(), "heat.png", Ground::Dark);

    std::fs::remove_file(images.join("heat.png.dark1")).expect("its own file goes");

    assert_eq!(
        read_picture(data.path(), &images.join("heat.png.dark1")).ok(),
        drawn
    );
}

#[test]
fn a_drawing_cut_short_by_a_power_failure_is_made_again() {
    let (data, images) = with_a_black_logo();
    std::fs::write(images.join("heat.png.dark1"), b"").expect("an empty file");

    let drawn = logo_on(data.path(), "heat.png", Ground::Dark);

    assert!(drawn.is_some_and(|png| png.starts_with(b"\x89PNG")));
}

#[test]
fn a_logo_that_is_not_there_yet_is_drawn_once_it_is() {
    let (data, images) = with_a_black_logo();
    let ronin = || logo_on(data.path(), "ronin.png", Ground::Dark);

    let before = ronin();
    std::fs::copy(images.join("heat.png"), images.join("ronin.png")).expect("a logo");

    assert_eq!(before, None);
    assert!(ronin().is_some());
}

#[test]
fn a_logo_is_drawn_where_the_drawing_cannot_be_kept() {
    let (data, images) = with_a_black_logo();
    std::fs::create_dir(images.join("heat.png.dark1")).expect("a folder of that name");

    let drawn = logo_on(data.path(), "heat.png", Ground::Dark);

    assert!(drawn.is_some());
}
