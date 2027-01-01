use super::*;
use crate::aac::highs::slot::SLOTS;

const LATER: usize = KEPT / 2;

// Slots in which a point turns so far from each to the next, in one band.
fn turning(band: usize, by: f32) -> Vec<Slot> {
    let each = (0..SLOTS + LATER).map(|nth| {
        let mut slot = Slot::SILENT;
        (slot.im[band], slot.re[band]) = (by * nth as f32).sin_cos();
        slot
    });
    each.collect()
}

fn places(slots: &[Slot]) -> Vec<Points<PLACES>> {
    let mut finer = Finer::new();
    let mut before = vec![Slot::SILENT; SLOTS];
    before[SLOTS - LATER..].clone_from_slice(&slots[..LATER]);
    finer.places(&[], &before);
    finer.places(&slots[..SLOTS], &slots[LATER..])
}

fn loudest(places: &Points<PLACES>) -> usize {
    let loud = |place: &usize| places.re[*place].hypot(places.im[*place]);
    let all = (0..PLACES).max_by(|one, other| loud(one).total_cmp(&loud(other)));
    all.expect("a place")
}

#[test]
fn a_sound_is_in_the_place_that_its_pitch_is_in() {
    for place in 0..PLACES {
        let middle = middle(place);
        let band = middle.max(0.0) as usize;
        let odd = if band % 2 == 1 { 1.0 } else { 0.0 };

        let heard = places(&turning(band, PI * (middle - band as f32 - odd)));

        assert_eq!(loudest(&heard[SLOTS / 2]), place, "at {middle}");
    }
}

#[test]
fn the_places_of_a_band_are_together_all_of_it() {
    for (band, by) in [(0, 0.4), (0, -2.9), (1, 1.9), (2, 0.1), (3, 2.0), (63, 1.0)] {
        let slots = turning(band, by);

        let heard = places(&slots);

        for (places, slot) in heard.iter().zip(&slots) {
            let apart = whole(places).with(slot, &[-1.0; BANDS]);
            let most = apart
                .re
                .iter()
                .chain(&apart.im)
                .fold(0.0, |most: f32, by| most.max(by.abs()));
            assert!(most < 1e-5, "{most} in band {band}");
        }
    }
}

#[test]
fn each_place_is_in_one_of_twenty_bands() {
    let told = told();

    assert_eq!(told[..NARROW], [0, 1, 2, 3, 1, 0, 5, 4, 6, 7]);
    let wide = |band: usize| told[band - SPLIT + NARROW];
    assert_eq!(
        [3, 4, 8, 9, 10, 11, 13, 14].map(wide),
        [8, 9, 13, 14, 14, 15, 15, 16]
    );
    assert_eq!(
        [17, 18, 22, 23, 34, 35, 63].map(wide),
        [16, 17, 17, 18, 18, 19, 19]
    );
}

#[test]
fn nothing_is_left_of_what_was_forgotten() {
    let mut finer = Finer::new();
    finer.places(&[], &turning(0, 0.4)[..SLOTS]);

    finer.begin();
    let heard = finer.places(&vec![Slot::SILENT; SLOTS], &vec![Slot::SILENT; SLOTS]);

    assert!(
        heard
            .iter()
            .all(|places| places.re == [0.0; PLACES] && places.im == [0.0; PLACES])
    );
}
