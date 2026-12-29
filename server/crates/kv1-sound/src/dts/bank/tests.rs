use super::*;

// What a band sounds like that is heard once.
fn heard_once(band: usize, is_exact: bool) -> Vec<f32> {
    let mut bank = Bank::new();
    (0..2 * REACH)
        .flat_map(|slot| {
            let mut bands = [0.0; BANDS];
            bands[band] = if slot == 0 { 1000.0 } else { 0.0 };
            bank.put_together(&bands, is_exact)
        })
        .collect()
}

fn alike(one: &[f32], other: &[f32]) -> f32 {
    one.iter().zip(other).map(|(one, other)| one * other).sum()
}

#[test]
fn a_band_is_heard_through_none_of_the_others_nor_through_its_next_sample() {
    for (is_exact, much) in [(true, 1e-5), (false, 2e-4)] {
        let all: Vec<_> = (0..BANDS).map(|band| heard_once(band, is_exact)).collect();
        let whole = alike(&all[7], &all[7]);

        for (at, one) in all.iter().enumerate() {
            for (with, other) in all.iter().enumerate() {
                for later in (0..REACH * BANDS).step_by(BANDS) {
                    let share = alike(&one[later..], other) / whole;
                    let expected = if at == with && later == 0 { 1.0 } else { 0.0 };

                    assert!(
                        (share - expected).abs() < much,
                        "{at} {with} {later} {share}"
                    );
                }
            }
        }
    }
}

#[test]
fn both_filters_are_as_loud() {
    let [exact, usual] = [true, false].map(|is_exact| heard_once(3, is_exact));

    assert!((alike(&exact, &exact) / alike(&usual, &usual) - 1.0).abs() < 1e-3);
}

#[test]
fn nothing_is_heard_after_a_silence() {
    let mut bank = Bank::new();
    bank.put_together(&[500.0; BANDS], false);

    bank.silence();

    assert_eq!(bank.put_together(&[0.0; BANDS], false), [0.0; BANDS]);
}
