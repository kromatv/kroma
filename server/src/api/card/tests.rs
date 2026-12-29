use super::*;

fn picture(width: u32, height: u32) -> Vec<u8> {
    let mut pixmap = Pixmap::new(width, height).unwrap();
    pixmap.fill(Color::from_rgba8(40, 90, 160, 255));
    pixmap.encode_png().unwrap()
}

fn card(base: &[u8]) -> Card<'_> {
    Card {
        base_png: base,
        label: "",
        logo_png: None,
        progress: None,
    }
}

#[test]
fn a_card_is_a_jpeg_and_each_thing_asked_of_it_changes_the_picture() {
    let base = picture(W, W * 9 / 16);
    let logo = picture(200, 60);

    let plain = render(&card(&base)).unwrap();
    let labelled = render(&Card {
        label: "Film",
        ..card(&base)
    })
    .unwrap();
    let signed = render(&Card {
        logo_png: Some(&logo),
        ..card(&base)
    })
    .unwrap();
    let halfway = render(&Card {
        progress: Some(0.5),
        ..card(&base)
    })
    .unwrap();

    assert!(plain.starts_with(&[0xff, 0xd8, 0xff]));
    assert_ne!(labelled, plain);
    assert_ne!(signed, plain);
    assert_ne!(halfway, plain);
}

#[test]
fn a_picture_that_cannot_be_read_makes_no_card() {
    assert_eq!(render(&card(b"not a picture")), None);
}

const DRAWN: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/src/api/card/top-shelf.png");

#[test]
fn a_top_shelf_card_is_drawn_as_the_picture_kept_beside_this_test() {
    let (base, logo) = (picture(2 * W, W * 9 / 8), picture(200, 60));
    let everything = Card {
        label: "Film",
        logo_png: Some(&logo),
        progress: Some(0.4),
        ..card(&base)
    };

    let now = drawn(&everything).unwrap();

    let kept = Pixmap::load_png(DRAWN).unwrap();
    let off = kept
        .data()
        .iter()
        .zip(now.data())
        .filter(|(kept, now)| kept.abs_diff(**now) > 2)
        .count();
    let copy = std::env::temp_dir().join("kroma-top-shelf.png");
    now.save_png(&copy).unwrap();
    assert_eq!(
        (now.width(), now.height(), off),
        (1280, 720, 0),
        "what is drawn now: {}",
        copy.display()
    );
}

#[test]
fn black_art_stays_black_under_the_shade_that_carries_the_text() {
    let mut black = Pixmap::new(W, W * 9 / 16).unwrap();
    black.fill(Color::BLACK);

    let now = drawn(&card(&black.encode_png().unwrap())).unwrap();

    let coloured = |y| {
        (0..W / 2).any(|x| now.pixel(x, y).unwrap() != Color::BLACK.premultiply().to_color_u8())
    };
    assert!(!(0..now.height()).any(coloured));
}

fn written(text: &str) -> Pixmap {
    let mut pixmap = Pixmap::new(60, 60).unwrap();
    let style = TextStyle {
        size: 30.0,
        color: WHITE,
        tracking: 0.0,
    };
    draw_text(&mut pixmap, &BADGE_FONT, text, 10.0, 30.0, &style);
    pixmap
}

#[test]
fn a_comma_hangs_below_the_line_the_letters_stand_on() {
    let comma = written(",");

    let lit = |y| (0..60).any(|x| comma.pixel(x, y).unwrap().alpha() > 0);
    assert_eq!((lit(27), lit(33), lit(45)), (true, true, false));
}

#[test]
fn a_space_sets_two_words_apart() {
    let end = |text| {
        let words = written(text);
        let lit = |x: &u32| (0..60).any(|y| words.pixel(*x, y).unwrap().alpha() > 0);
        (0..60).rev().find(lit)
    };

    assert!(end("I I") > end("II"));
}

#[test]
fn a_title_just_begun_shows_no_amber_on_its_bar() {
    let base = picture(W, W * 9 / 16);
    let at = |progress| {
        let bar = drawn(&Card {
            progress: Some(progress),
            ..card(&base)
        })
        .unwrap();
        let first = bar.pixel(MARGIN as u32, bar.height() - 8).unwrap();
        (first.red(), first.green(), first.blue()) == ACCENT
    };

    assert_eq!((at(0.0), at(0.1)), (false, true));
}
