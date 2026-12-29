use super::super::testing::{Shown, shown};
use super::*;

const WIDTH: u16 = 5;

// Rows of five pixels that go through `count` colours, the first ones seen through.
fn drawn(count: usize) -> (Bitmap, Vec<Colour>) {
    let colours: Vec<Colour> = (0..count)
        .map(|nth| [nth as u8, 7, 9, if nth < 2 { 100 + nth as u8 } else { 255 }])
        .collect();
    let height = count.div_ceil(WIDTH.into()).max(2) as u16;
    let mut bitmap = Bitmap::new((WIDTH, height), colours.clone()).expect("a bitmap");
    let pixels = bitmap.pixels.iter_mut().enumerate();
    pixels.for_each(|(at, pixel)| *pixel = (at % count) as u8);
    let expected = bitmap
        .pixels
        .iter()
        .map(|pixel| colours[usize::from(*pixel)])
        .collect();
    (bitmap, expected)
}

#[test]
fn a_file_shows_every_pixel_in_as_few_bits_as_its_colours_need() {
    for (count, bits) in [
        (1, 1),
        (2, 1),
        (3, 2),
        (4, 2),
        (5, 4),
        (16, 4),
        (17, 8),
        (256, 8),
    ] {
        let (bitmap, pixels) = drawn(count);

        let shown = shown(&written(&bitmap));

        let size = bitmap.size();
        assert_eq!(
            shown,
            Shown {
                size: (size.0.into(), size.1.into()),
                bits,
                pixels
            }
        );
    }
}

#[test]
fn colours_that_are_not_seen_are_one() {
    let colours = vec![[1, 2, 3, 0], [4, 5, 6, 0], [7, 8, 9, 255]];
    let mut bitmap = Bitmap::new((4, 1), colours).expect("a bitmap");
    bitmap.pixels.copy_from_slice(&[0, 1, 2, 200]);

    let shown = shown(&written(&bitmap));

    assert_eq!(shown.bits, 1);
    assert_eq!(shown.pixels, [UNSEEN, UNSEEN, [7, 8, 9, 255], UNSEEN]);
}

#[test]
fn every_chunk_can_be_checked() {
    let file = written(&drawn(3).0);

    let end = &file[file.len() - 12..];

    assert_eq!(end, b"\0\0\0\0IEND\xAE\x42\x60\x82");
}
