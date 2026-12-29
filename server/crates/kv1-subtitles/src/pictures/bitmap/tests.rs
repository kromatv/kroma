use super::{Bitmap, Colour};

const NOTHING: Colour = [9, 9, 9, 0];
const RED: Colour = [255, 0, 0, 255];

fn bitmap(size: (u16, u16), pixels: &[u8]) -> Bitmap {
    let mut bitmap = Bitmap::new(size, vec![NOTHING, RED]).expect("a bitmap");
    bitmap.pixels.copy_from_slice(pixels);
    bitmap
}

#[test]
fn a_size_no_subtitle_has_is_refused() {
    let sizes = [(0, 9), (9, 0), (u16::MAX, u16::MAX)];

    assert!(
        sizes
            .iter()
            .all(|size| Bitmap::new(*size, vec![RED]).is_none())
    );
    assert!(Bitmap::new((9, 9), Vec::new()).is_none());
}

#[test]
fn only_what_is_seen_is_kept() {
    let drawn = bitmap((4, 4), &[0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 7, 0]);

    let kept = drawn.trimmed();

    assert_eq!(kept, Some(((1, 1), bitmap((2, 2), &[1, 0, 0, 1]))));
}

#[test]
fn a_picture_nothing_is_seen_of_is_none() {
    let drawn = bitmap((2, 2), &[0, 0, 7, 0]);

    assert_eq!(drawn.trimmed(), None);
}

#[test]
fn a_part_is_cut_at_the_edges() {
    let drawn = bitmap((3, 2), &[1, 0, 1, 0, 1, 0]);

    let within = drawn.cropped([1, 0, 1, 2]);
    let across = drawn.cropped([1, 1, 9, 9]);
    let outside = [drawn.cropped([3, 0, 1, 1]), drawn.cropped([0, 2, 1, 1])];

    assert_eq!(within, Some(bitmap((1, 2), &[0, 1])));
    assert_eq!(across, Some(bitmap((2, 1), &[1, 0])));
    assert_eq!(outside, [None, None]);
}

#[test]
fn a_row_past_the_last_is_empty() {
    let mut drawn = bitmap((2, 2), &[0, 1, 1, 0]);

    assert_eq!(drawn.row(1), [1, 0]);
    assert!([2, usize::MAX].iter().all(|y| drawn.row(*y).is_empty()));
}
