use super::*;

#[test]
fn channels_are_added_as_loud_as_their_place_says() {
    let channels = [vec![100, -100], vec![10, 20], vec![1000, 1000], vec![2, 4]];
    let gains = [Place::Left, Place::Right, Place::Bass, Place::Behind].map(Place::gain::<STEREO>);
    let mut sound = vec![7.0];

    mix(&channels, (&gains, 2.0), &mut sound);

    assert_eq!(sound, [7.0, 202.0, 22.0, -196.0, 44.0]);
}

#[test]
fn no_channel_is_no_sound() {
    let mut sound = Vec::new();

    mix::<i32, STEREO>(&[], (&[], 1.0), &mut sound);

    assert_eq!(sound, []);
}

#[test]
fn one_speaker_plays_what_is_in_the_middle_as_loud_as_it_is() {
    use Place::{AroundLeft, Bass, Left, Middle, Right};

    let gains = [Left, Middle, Right, AroundLeft, Bass].map(Place::gain::<MONO>);

    for ([gain], wanted) in gains.into_iter().zip([LESS, 1.0, LESS, 0.5, 0.0]) {
        assert!((gain - wanted).abs() < 1e-6, "{gain} {wanted}");
    }
}
