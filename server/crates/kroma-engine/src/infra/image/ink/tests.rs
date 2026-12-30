use tiny_skia::{Color, ColorU8, FillRule, Paint, PathBuilder, Pixmap, Rect, Transform};

use super::{logo_on, redrawn, Ground};
use crate::infra::image::images_dir;

type Painted = (Rect, [u8; 3]);

fn at(x: f32, y: f32, width: f32, height: f32) -> Rect {
    Rect::from_xywh(x, y, width, height).expect("a rectangle")
}

fn whole() -> Rect {
    at(10.0, 10.0, 180.0, 60.0)
}

fn logo(parts: &[Painted]) -> Vec<u8> {
    let mut drawn = Pixmap::new(200, 80).expect("a picture");
    for (part, [red, green, blue]) in parts {
        let mut paint = Paint::default();
        paint.set_color(Color::from_rgba8(*red, *green, *blue, 255));
        let path = PathBuilder::from_rect(*part);
        drawn.fill_path(
            &path,
            &paint,
            FillRule::Winding,
            Transform::identity(),
            None,
        );
    }
    drawn.encode_png().expect("a png")
}

fn seen(png: &[u8], x: u32, y: u32) -> ColorU8 {
    let drawn = Pixmap::decode_png(png).expect("a picture");
    drawn.pixel(x, y).expect("a pixel").demultiply()
}

fn drawn_on(ground: Ground, rgb: [u8; 3]) -> Option<[u8; 3]> {
    let png = redrawn(&logo(&[(whole(), rgb)]), ground)?;
    let middle = seen(&png, 100, 40);
    Some([middle.red(), middle.green(), middle.blue()])
}

#[test]
fn a_black_logo_comes_out_white_on_a_dark_page() {
    assert_eq!(drawn_on(Ground::Dark, [0, 0, 0]), Some([255, 255, 255]));
    assert_eq!(drawn_on(Ground::Dark, [30, 30, 30]), Some([225, 225, 225]));
}

#[test]
fn a_white_logo_comes_out_black_on_a_light_page() {
    assert_eq!(drawn_on(Ground::Light, [255, 255, 255]), Some([0, 0, 0]));
}

#[test]
fn a_logo_that_shows_is_left_alone() {
    for (ground, rgb) in [
        (Ground::Dark, [255, 255, 255]),
        (Ground::Dark, [229, 9, 20]),
        (Ground::Light, [0, 0, 0]),
        (Ground::Light, [20, 40, 160]),
    ] {
        assert_eq!(drawn_on(ground, rgb), None, "{rgb:?} on {ground:?}");
    }
}

#[test]
fn a_coloured_logo_keeps_its_hue_and_changes_its_light() {
    let [red, green, blue] = drawn_on(Ground::Dark, [90, 0, 10]).expect("a dark red");
    assert!(
        red > 200 && green < 110 && blue < 110,
        "{red} {green} {blue}"
    );

    let [red, green, blue] = drawn_on(Ground::Dark, [0, 0, 140]).expect("a dark blue");
    assert!(
        blue == 255 && red == green && red > 100,
        "{red} {green} {blue}"
    );

    let [red, green, blue] = drawn_on(Ground::Light, [255, 220, 0]).expect("a yellow");
    assert!(
        red > green && blue == 0 && red < 170,
        "{red} {green} {blue}"
    );
}

#[test]
fn what_already_shows_in_a_logo_stays_as_it_is_when_the_rest_is_redrawn() {
    let gold = (at(10.0, 10.0, 30.0, 60.0), [240, 200, 60]);
    let black = (at(60.0, 10.0, 130.0, 60.0), [0, 0, 0]);

    let png = redrawn(&logo(&[gold, black]), Ground::Dark).expect("mostly black");

    assert_eq!(seen(&png, 25, 40), ColorU8::from_rgba(240, 200, 60, 255));
    assert_eq!(seen(&png, 120, 40), ColorU8::from_rgba(255, 255, 255, 255));
}

#[test]
fn a_word_the_page_swallows_turns_and_the_letter_on_a_plate_beside_it_stays() {
    let plate = (at(10.0, 10.0, 60.0, 60.0), [0, 70, 40]);
    let letter = (at(25.0, 20.0, 30.0, 40.0), [255, 255, 255]);
    let word = (at(90.0, 10.0, 100.0, 60.0), [255, 255, 255]);

    let png = redrawn(&logo(&[plate, letter, word]), Ground::Light).expect("a white word");

    assert_eq!(seen(&png, 140, 40), ColorU8::from_rgba(0, 0, 0, 255));
    assert_eq!(seen(&png, 40, 40), ColorU8::from_rgba(255, 255, 255, 255));
    assert_eq!(seen(&png, 15, 15), ColorU8::from_rgba(0, 70, 40, 255));
}

#[test]
fn a_white_word_and_its_black_shadow_trade_places_on_a_light_page() {
    let word = (at(10.0, 10.0, 180.0, 56.0), [255, 255, 255]);
    let shadow = (at(10.0, 66.0, 180.0, 4.0), [0, 0, 0]);

    let png = redrawn(&logo(&[word, shadow]), Ground::Light).expect("a white word");

    assert_eq!(seen(&png, 100, 40), ColorU8::from_rgba(0, 0, 0, 255));
    assert_eq!(seen(&png, 100, 68), ColorU8::from_rgba(255, 255, 255, 255));
}

#[test]
fn a_faded_colour_the_page_swallows_keeps_its_hue() {
    let [red, green, blue] = drawn_on(Ground::Light, [205, 228, 238]).expect("a pale blue");
    assert!(
        red < green && green < blue && blue < 160,
        "{red} {green} {blue}"
    );

    let [red, green, blue] = drawn_on(Ground::Dark, [52, 34, 24]).expect("a deep copper");
    assert!(
        red > green && green > blue && red > 140,
        "{red} {green} {blue}"
    );
}

#[test]
fn a_yellow_letter_among_strong_ones_keeps_its_colour() {
    let letters = [[230, 40, 30], [255, 200, 0], [20, 90, 200]];
    let drawn = [0.0, 65.0, 130.0].map(|x| at(x + 5.0, 10.0, 55.0, 60.0));
    let parts: Vec<Painted> = drawn.into_iter().zip(letters).collect();

    assert_eq!(redrawn(&logo(&parts), Ground::Light), None);
}

#[test]
fn a_silver_logo_gets_darker_as_one_on_a_light_page() {
    let silver = [[225; 3], [170; 3], [160; 3]];
    let drawn = [0.0, 65.0, 130.0].map(|x| at(x + 5.0, 10.0, 55.0, 60.0));
    let parts: Vec<Painted> = drawn.into_iter().zip(silver).collect();

    let png = redrawn(&logo(&parts), Ground::Light).expect("a silver logo");

    for x in [30, 95, 160] {
        assert_eq!(seen(&png, x, 40), ColorU8::from_rgba(144, 144, 144, 255));
    }
}

#[test]
fn a_gold_logo_gets_darker_and_the_dark_plate_beside_it_keeps_its_letter() {
    let plate = (at(10.0, 10.0, 70.0, 60.0), [0, 0, 0]);
    let letter = (at(40.0, 25.0, 10.0, 30.0), [240, 200, 60]);
    let word = (at(85.0, 10.0, 105.0, 60.0), [240, 200, 60]);

    let png = redrawn(&logo(&[plate, letter, word]), Ground::Light).expect("a gold word");

    assert_eq!(seen(&png, 45, 40), ColorU8::from_rgba(240, 200, 60, 255));
    assert_eq!(seen(&png, 150, 40), ColorU8::from_rgba(171, 142, 40, 255));
}

#[test]
fn white_words_on_a_dark_plate_are_left_alone() {
    let plate = (whole(), [20, 20, 20]);
    let line = |y| (at(20.0, y, 160.0, 5.0), [250, 250, 250]);

    let png = logo(&[plate, line(20.0), line(32.0), line(44.0), line(56.0)]);

    assert_eq!(redrawn(&png, Ground::Dark), None);
    assert_eq!(redrawn(&png, Ground::Light), None);
}

#[test]
fn the_clear_part_of_a_logo_stays_clear() {
    let png = redrawn(&logo(&[(whole(), [0, 0, 0])]), Ground::Dark).expect("redrawn");

    assert_eq!(seen(&png, 2, 2).alpha(), 0);
    assert_eq!(seen(&png, 100, 40).alpha(), 255);
}

#[test]
fn a_blank_picture_and_one_that_is_none_are_left_alone() {
    assert_eq!(redrawn(&logo(&[]), Ground::Dark), None);
    assert_eq!(redrawn(b"no picture", Ground::Dark), None);
}

#[test]
fn a_kept_logo_is_read_by_its_name_and_an_opaque_picture_is_no_logo() {
    let data = tempfile::tempdir().expect("a folder");
    let images = images_dir(data.path());
    std::fs::create_dir_all(&images).expect("the pictures");
    let black = logo(&[(whole(), [0, 0, 0])]);
    std::fs::write(images.join("black.png"), &black).expect("a logo");
    std::fs::write(images.join("poster.webp"), b"RIFF\x00\x00\x00\x00WEBP").expect("a poster");

    let kept = |name| logo_on(data.path(), name, Ground::Dark);

    assert_eq!(kept("black.png"), redrawn(&black, Ground::Dark));
    assert_eq!(kept("poster.webp"), None);
    assert_eq!(kept("gone.png"), None);
}
