use tiny_skia::{Color, ColorU8, Paint, Pixmap, Shader, Transform};

use super::{at, logo, seen, three, Painted};
use crate::infra::image::ink::{redrawn, Ground};

const GOLD: [u8; 3] = [240, 200, 60];

#[test]
fn a_silver_logo_gets_darker_as_one_on_a_light_page() {
    let silver = [[225; 3], [170; 3], [160; 3]];

    let png = redrawn(&logo(&three(silver)), Ground::Light).expect("a silver logo");

    for x in [30, 95, 160] {
        assert_eq!(seen(&png, x, 40), ColorU8::from_rgba(139, 139, 139, 255));
    }
}

#[test]
fn white_and_gold_letters_all_get_darker_and_none_turns_black_alone() {
    let letters = [[245; 3], [205, 185, 140], [205, 185, 140]];

    let png = redrawn(&logo(&three(letters)), Ground::Light).expect("a pale logo");

    for x in [30, 95, 160] {
        assert!(seen(&png, x, 40).red() > 100, "the letter at {x}");
    }
}

#[test]
fn a_silver_letter_turns_with_the_white_ones_around_it() {
    let letters = [[255; 3], [160; 3], [255; 3]];

    let png = redrawn(&logo(&three(letters)), Ground::Light).expect("a white logo");

    assert_eq!(seen(&png, 30, 40), ColorU8::from_rgba(0, 0, 0, 255));
    assert_eq!(seen(&png, 95, 40), ColorU8::from_rgba(95, 95, 95, 255));
}

#[test]
fn a_gold_logo_gets_darker_with_its_letter_on_a_dark_plate() {
    let plate = (at(10.0, 10.0, 70.0, 60.0), [0, 0, 0]);
    let letter = (at(40.0, 25.0, 10.0, 30.0), GOLD);
    let word = (at(85.0, 10.0, 105.0, 60.0), GOLD);

    let png = redrawn(&logo(&[plate, letter, word]), Ground::Light).expect("a gold word");

    assert_eq!(seen(&png, 45, 40), seen(&png, 150, 40));
    assert_ne!(seen(&png, 150, 40), ColorU8::from_rgba(240, 200, 60, 255));
    assert_eq!(seen(&png, 15, 15), ColorU8::from_rgba(0, 0, 0, 255));
}

#[test]
fn gold_letters_mostly_on_dark_plates_keep_their_colour() {
    let plate = |x| (at(x, 5.0, 60.0, 70.0), [0, 0, 0]);
    let letter = |x| (at(x, 15.0, 40.0, 50.0), GOLD);
    let alone = (at(145.0, 10.0, 45.0, 60.0), GOLD);

    let png = logo(&[plate(5.0), letter(15.0), plate(70.0), letter(80.0), alone]);

    assert_eq!(redrawn(&png, Ground::Light), None);
}

#[test]
fn a_white_patch_inside_a_coloured_letter_stays_when_the_white_words_turn() {
    let ring = (at(10.0, 5.0, 70.0, 70.0), [250, 225, 60]);
    let patch = (at(25.0, 20.0, 40.0, 40.0), [255, 255, 255]);
    let letter = (at(90.0, 5.0, 60.0, 70.0), [20, 90, 200]);
    let word = (at(160.0, 20.0, 30.0, 20.0), [255, 255, 255]);

    let png = redrawn(&logo(&[ring, patch, letter, word]), Ground::Light).expect("a white word");

    assert_eq!(seen(&png, 45, 40), ColorU8::from_rgba(255, 255, 255, 255));
    assert_eq!(seen(&png, 175, 30), ColorU8::from_rgba(0, 0, 0, 255));
}

#[test]
fn a_white_letter_inside_a_glow_turns_with_the_others() {
    let glow = (at(10.0, 5.0, 50.0, 70.0), [200, 235, 160]);
    let letter = |x| (at(x, 15.0, 30.0, 50.0), [255, 255, 255]);
    let parts = [
        glow,
        letter(20.0),
        letter(70.0),
        letter(110.0),
        letter(150.0),
    ];

    let png = redrawn(&logo(&parts), Ground::Light).expect("a white word");

    assert_eq!(seen(&png, 35, 40), ColorU8::from_rgba(0, 0, 0, 255));
    assert_eq!(seen(&png, 125, 40), ColorU8::from_rgba(0, 0, 0, 255));
}

fn framed_signs() -> [Painted; 4] {
    let sign = |x| (at(x, 10.0, 58.0, 60.0), [0, 0, 0]);
    let inside = |x| (at(x, 18.0, 42.0, 44.0), [255, 255, 255]);
    [sign(5.0), inside(13.0), sign(70.0), inside(78.0)]
}

#[test]
fn white_signs_in_a_black_frame_all_stay_when_the_page_swallows_half_of_one() {
    let sign = (at(135.0, 10.0, 58.0, 60.0), [0, 0, 0]);
    let inside = (at(135.0, 28.0, 58.0, 42.0), [255, 255, 255]);

    let png = logo(&[&framed_signs()[..], &[sign, inside]].concat());

    assert_eq!(redrawn(&png, Ground::Light), None);
}

#[test]
fn a_white_word_turns_beside_white_signs_in_a_black_frame() {
    let word = (at(150.0, 10.0, 10.0, 60.0), [255, 255, 255]);

    let png = logo(&[&framed_signs()[..], &[word]].concat());
    let png = redrawn(&png, Ground::Light).expect("a white word");

    assert_eq!(seen(&png, 155, 40), ColorU8::from_rgba(0, 0, 0, 255));
    assert_eq!(seen(&png, 34, 40), ColorU8::from_rgba(255, 255, 255, 255));
}

#[test]
fn a_letter_in_a_faint_halo_of_its_own_turns_with_the_word() {
    let word = (at(10.0, 10.0, 110.0, 60.0), [255, 255, 255]);
    let halo = Pixmap::decode_png(&logo(&[word, (at(150.0, 25.0, 20.0, 30.0), [255; 3])]));
    let mut halo = halo.expect("a logo");
    halo.fill_rect(
        at(130.0, 5.0, 60.0, 70.0),
        &Paint {
            shader: Shader::SolidColor(Color::from_rgba8(255, 255, 255, 12)),
            ..Paint::default()
        },
        Transform::identity(),
        None,
    );

    let png = redrawn(&halo.encode_png().expect("a png"), Ground::Light).expect("a white word");

    assert_eq!(seen(&png, 160, 40), ColorU8::from_rgba(0, 0, 0, 255));
}
