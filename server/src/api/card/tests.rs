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
