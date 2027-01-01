use super::*;

// How loud the echo of each place is, slot after slot, where `heard` tells how loud it is and
// how far it is turned.
fn echoes(heard: impl Fn(usize) -> (f32, f32), slots: usize) -> Vec<[f32; PLACES]> {
    let mut echo = Echo::new();
    let each = (0..slots).map(|nth| {
        let (loud, turned) = heard(nth);
        let echo = echo.next(&Points {
            re: [loud * turned.cos(); PLACES],
            im: [loud * turned.sin(); PLACES],
        });
        from_fn(|place| echo.re[place].hypot(echo.im[place]))
    });
    each.collect()
}

fn once(nth: usize) -> (f32, f32) {
    (if nth == 0 { 1.0 } else { 0.0 }, 0.0)
}

#[test]
fn a_steady_sound_echoes_as_loud_as_it_is() {
    for by in [0.3, -1.1, 2.9] {
        let heard = echoes(|nth| (100.0, by * nth as f32), 400);

        for (place, loud) in heard[399].iter().enumerate() {
            assert!((loud - 100.0).abs() < 0.1, "{loud} in place {place}");
        }
    }
}

#[test]
fn a_sound_echoes_once_or_over_and_over() {
    let heard = echoes(once, 40);

    let when = |place: usize| -> Vec<usize> {
        let each = heard.iter().enumerate();
        each.filter(|(_, loud)| loud[place] > 1e-6)
            .map(|(nth, _)| nth)
            .collect()
    };
    assert_eq!(
        [when(29), when(30), when(41)].map(|when| when[0]),
        [2, 14, 14]
    );
    assert_eq!([when(30), when(41)], [[14], [14]]);
    assert_eq!([when(42), when(PLACES - 1)], [[1], [1]]);
    assert!(when(0).len() > 20);
}

#[test]
fn a_sound_that_is_over_at_once_echoes_less() {
    const LOUD: f32 = 0.75 * 0.25;
    const UNDER: f32 = 1.5 * 0.25 * 0.765_928_3;

    let heard = echoes(once, 2);

    assert!(
        (heard[1][PLACES - 1] - LOUD / UNDER).abs() < 1e-5,
        "{}",
        heard[1][PLACES - 1]
    );
}

#[test]
fn an_echo_dies_down_sooner_the_higher_the_sound_is() {
    let loud = |place: usize| Link::of(3, 0.5, 0.0).loud[place];

    assert_eq!([0, 10].map(loud), [0.5; 2]);
    assert!((loud(11) - 0.475).abs() < 1e-6);
    assert!((loud(29) - 0.025).abs() < 1e-6);
}
