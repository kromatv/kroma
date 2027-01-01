use super::*;
use crate::aac::highs::grid::Grid;
use crate::aac::highs::testing::HEAD;
use crate::bits::Bits;
use crate::bits::testing::written;

/// A band over the first of the high ones, which the low notes still reach.
const BAND: usize = 20;
/// How much of the frame before is heard at the start of the next.
const OVER: usize = KEPT - LATER;

fn silent(bands: &Bands) -> Told {
    Told {
        grid: Grid {
            edges: vec![0, SLOTS / 2],
            is_fine: vec![true],
            noise: vec![0, SLOTS / 2],
            sudden: None,
            is_whole: true,
        },
        loud: vec![vec![0.0; bands.fine.len() - 1]],
        noise: vec![vec![0.0]],
        calm: vec![0],
        tones: vec![false; bands.fine.len() - 1],
    }
}

#[test]
fn what_the_low_notes_had_over_the_last_bands_is_not_heard_later() {
    let head = Head::read(&mut Bits::at(&written(&HEAD), 0));
    let bands = Bands::of(&head, 48_000).expect("bands");
    let told = silent(&bands);
    let pitch = std::f32::consts::PI * (BAND as f32 + 0.5) / LOWS as f32;
    let samples: Vec<f32> = (0..SLOTS * LOWS)
        .map(|at| (pitch * at as f32).sin())
        .collect();
    let mut side = Side::default();
    let mut split = Split::new();
    let mut hear = |told| {
        side.hear(&samples, told, &mut split);
        let mut slots = vec![Slot::SILENT; SLOTS];
        side.add(1.0, &mut slots);
        let loud = slots
            .iter()
            .map(|slot| slot.re[BAND].hypot(slot.im[BAND]) > 0.1);
        loud.collect::<Vec<_>>()
    };
    hear(None);

    let made = hear(Some((&told, (&head, &bands))));
    let after = hear(None);

    assert_eq!(made, [false; SLOTS]);
    assert_eq!(after[..OVER], [false; OVER]);
    assert_eq!(after[OVER..], [true; SLOTS - OVER]);
}
