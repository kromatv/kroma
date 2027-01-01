use super::*;
use crate::aac::highs::grid::Grid;
use crate::aac::highs::head::Head;
use crate::aac::highs::slot::SLOTS;
use crate::aac::highs::testing::HEAD;
use crate::bits::Bits;
use crate::bits::testing::written;

const BAND: usize = 13;

// Two parts of nothing but a tone in the lowest band, and where a sudden sound begins.
fn told(bands: &Bands, sudden: Option<usize>) -> Told {
    let count = bands.fine.len() - 1;
    Told {
        grid: Grid {
            edges: vec![0, 8, 16],
            is_fine: vec![true; 2],
            noise: vec![0, 16],
            sudden,
            is_whole: false,
        },
        loud: vec![vec![1e6; count]; 2],
        noise: vec![vec![0.0]],
        calm: vec![0],
        tones: (0..count).map(|band| band == 0).collect(),
    }
}

// Whether the tone is heard in each part.
fn heard(fitted: &mut Fitted, sudden: Option<usize>) -> [bool; 2] {
    let head = Head::read(&mut Bits::at(&written(&HEAD), 0));
    let bands = Bands::of(&head, 48_000).expect("bands");
    let mut slots = vec![Slot::SILENT; SLOTS];
    fitted.fit(&told(&bands, sudden), (&bands, &head.limits), &mut slots);
    let loud = |slot: &Slot| slot.re[BAND].hypot(slot.im[BAND]) > 100.0;
    [&slots[..SLOTS / 2], &slots[SLOTS / 2..]].map(|slots| slots.iter().any(loud))
}

#[test]
fn a_tone_begins_with_the_sudden_sound_of_its_frame() {
    let first =
        [None, Some(0), Some(1), Some(2)].map(|sudden| heard(&mut Fitted::default(), sudden));

    assert_eq!(first, [[true; 2], [true; 2], [false, true], [false; 2]]);
}

#[test]
fn a_tone_that_was_heard_goes_on_before_the_sudden_sound() {
    let next = [None, Some(1), Some(2)].map(|sudden| {
        let mut fitted = Fitted::default();
        heard(&mut fitted, sudden);
        heard(&mut fitted, Some(1))
    });

    assert_eq!(next, [[true; 2], [true; 2], [false, true]]);
}
