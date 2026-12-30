use tiny_skia::{BlendMode, Color, ColorU8, Paint, Pixmap, Rect, Transform};

use super::{at, logo, seen, whole};
use crate::infra::image::ink::light::{contrast, linear, luminance};
use crate::infra::image::ink::{redrawn, Ground};

const GOLD: [u8; 3] = [255, 205, 0];
const DARK_FILM: f32 = 0.5;

fn filled(size: (u32, u32), parts: &[(Rect, [u8; 4])]) -> Vec<u8> {
    let mut drawn = Pixmap::new(size.0, size.1).expect("a picture");
    for (part, [red, green, blue, alpha]) in parts {
        let mut paint = Paint::default();
        paint.set_color(Color::from_rgba8(*red, *green, *blue, *alpha));
        drawn.fill_rect(*part, &paint, Transform::identity(), None);
    }
    drawn.encode_png().expect("a png")
}

fn light_at(png: &[u8], x: u32, y: u32) -> f32 {
    luminance(linear(seen(png, x, y)))
}

fn dark_dots_from(png: &[u8], from: u32, y: u32) -> usize {
    let across = (from..from + 40).take_while(|x| light_at(png, *x, y) < 0.1);
    across.count()
}

#[test]
fn a_gold_logo_keeps_its_gold_inside_a_dark_edge_on_a_light_page() {
    let png = redrawn(&logo(&[(whole(), GOLD)]), Ground::Light).expect("a gold logo");

    let gold = seen(&png, 100, 40);
    assert!(
        gold.red() > 220 && gold.green() > 150 && gold.blue() < 20,
        "{gold:?}"
    );
    for (x, y) in [(10, 40), (189, 40), (100, 10), (100, 69), (10, 10)] {
        let edge = contrast(light_at(&png, x, y), DARK_FILM);
        assert!(edge > 4.5, "{edge} at {x}, {y}");
    }
}

#[test]
fn the_edge_keeps_the_hue_of_the_letter() {
    let png = redrawn(&logo(&[(whole(), GOLD)]), Ground::Light).expect("a gold logo");

    let edge = seen(&png, 10, 40);

    assert!(
        edge.red() > edge.green() && edge.green() > edge.blue(),
        "{edge:?}"
    );
}

#[test]
fn a_silver_logo_gets_the_edge_too() {
    let png = redrawn(&logo(&[(whole(), [185; 3])]), Ground::Light).expect("a silver logo");

    assert!(light_at(&png, 10, 40) < 0.07);
    assert!(light_at(&png, 100, 40) > 0.2);
}

#[test]
fn the_edge_is_as_wide_on_the_screen_whatever_the_shape_of_the_logo() {
    let gold = [255, 205, 0, 255];
    let edge_of = |size: (u32, u32)| {
        let (width, height) = (size.0 as f32, size.1 as f32);
        let part = at(20.0, 20.0, width - 40.0, height - 40.0);
        let png = redrawn(&filled(size, &[(part, gold)]), Ground::Light).expect("a gold logo");
        let dark = dark_dots_from(&png, 20, size.1 / 2);
        let inside = light_at(&png, 20 + dark as u32, size.1 / 2);
        assert!(inside > 0.35, "{inside} past the edge of {size:?}");
        dark
    };

    assert_eq!(edge_of((200, 80)), 1);
    assert_eq!(edge_of((500, 160)), 2);
    assert_eq!(edge_of((500, 420)), 5);
}

#[test]
fn a_letter_that_fills_the_picture_has_its_edge_at_the_border() {
    let full = (at(0.0, 0.0, 200.0, 80.0), [255, 205, 0, 255]);

    let png = redrawn(&filled((200, 80), &[full]), Ground::Light).expect("a gold logo");

    for (x, y) in [(0, 40), (199, 40), (100, 0), (100, 79)] {
        assert!(light_at(&png, x, y) < 0.07, "at {x}, {y}");
    }
    assert!(light_at(&png, 3, 40) > 0.3);
}

#[test]
fn the_edge_turns_the_corners_of_a_hole_in_a_letter() {
    let gold = |x, y, width, height| (at(x, y, width, height), GOLD);
    let ring = [
        gold(10.0, 10.0, 180.0, 20.0),
        gold(10.0, 50.0, 180.0, 20.0),
        gold(10.0, 30.0, 60.0, 20.0),
        gold(130.0, 30.0, 60.0, 20.0),
    ];

    let png = redrawn(&logo(&ring), Ground::Light).expect("a gold ring");

    for (x, y) in [(69, 29), (130, 29), (69, 50), (130, 50)] {
        assert!(light_at(&png, x, y) < 0.3, "the corner at {x}, {y}");
    }
}

#[test]
fn the_edge_runs_along_the_darker_side_of_a_letter_too() {
    let gold = (at(10.0, 10.0, 180.0, 40.0), GOLD);
    let shade = (at(10.0, 50.0, 180.0, 20.0), [150, 90, 0]);

    let png = redrawn(&logo(&[gold, shade]), Ground::Light).expect("a gold logo");

    assert!(light_at(&png, 10, 60) < 0.07);
    assert_eq!(seen(&png, 100, 60), ColorU8::from_rgba(150, 90, 0, 255));
}

#[test]
fn a_thin_letter_gets_a_thinner_edge_than_the_thick_one_beside_it() {
    let gold = [255, 205, 0, 255];
    let thick = (at(20.0, 20.0, 200.0, 380.0), gold);
    let thin = (at(260.0, 20.0, 8.0, 380.0), gold);
    let hair = (at(320.0, 20.0, 2.0, 380.0), gold);

    let png = redrawn(&filled((500, 420), &[thick, thin, hair]), Ground::Light);
    let png = png.expect("a gold logo");

    assert_eq!(dark_dots_from(&png, 20, 200), 5);
    assert_eq!(dark_dots_from(&png, 260, 200), 1);
    assert!(light_at(&png, 264, 200) > 0.35);
    let hair = light_at(&png, 320, 200);
    assert!(hair > 0.12 && hair < 0.25, "{hair}");
}

#[test]
fn a_worn_dot_in_a_letter_has_no_edge_and_a_real_hole_has_one() {
    let mut drawn = Pixmap::decode_png(&logo(&[(whole(), GOLD)])).expect("a logo");
    for hole in [at(50.0, 40.0, 2.0, 2.0), at(140.0, 35.0, 10.0, 10.0)] {
        let clear = Paint {
            blend_mode: BlendMode::Clear,
            ..Paint::default()
        };
        drawn.fill_rect(hole, &clear, Transform::identity(), None);
    }

    let png = redrawn(&drawn.encode_png().expect("a png"), Ground::Light).expect("a gold logo");

    assert!(light_at(&png, 49, 40) > 0.35);
    assert!(light_at(&png, 139, 40) < 0.07);
}

#[test]
fn a_letter_on_a_plate_has_no_edge_against_the_plate() {
    let plate = (at(10.0, 10.0, 70.0, 60.0), [0, 0, 0]);
    let letter = (at(40.0, 25.0, 10.0, 30.0), GOLD);
    let word = (at(85.0, 10.0, 105.0, 60.0), GOLD);

    let png = redrawn(&logo(&[plate, letter, word]), Ground::Light).expect("a gold word");

    assert_eq!(seen(&png, 40, 40), seen(&png, 45, 40));
}

#[test]
fn a_faint_glow_keeps_its_light_around_a_letter() {
    let glow = (at(5.0, 5.0, 190.0, 70.0), [255, 205, 0, 25]);
    let letter = (at(40.0, 20.0, 120.0, 40.0), [255, 205, 0, 255]);

    let png = redrawn(&filled((200, 80), &[glow, letter]), Ground::Light).expect("a gold logo");

    assert!(light_at(&png, 15, 40) > 0.3);
    assert!(light_at(&png, 40, 40) < 0.07);
}

#[test]
fn a_logo_on_a_dark_page_has_no_edge() {
    let png = redrawn(&logo(&[(whole(), [90, 0, 10])]), Ground::Dark).expect("a dark red");

    assert_eq!(seen(&png, 10, 40), seen(&png, 100, 40));
}
