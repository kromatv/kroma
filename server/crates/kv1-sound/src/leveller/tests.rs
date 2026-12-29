use super::*;

const RATE: u32 = 48_000;
const AS_LOUD: f32 = LOUDEST as f32;
const LEVELS: Levels = Levels {
    before: 1.0,
    threshold: 0.063,
    ratio: 4.0,
    attack: 10.0,
    release: 250.0,
    knee: 6.0,
    gain: 1.4,
};

// What a second of steady sound as loud as `level` has become at its end.
fn levelled(level: f32) -> f32 {
    let mut sound = vec![level * AS_LOUD; 2 * RATE as usize];
    Leveller::new(RATE, &LEVELS).level::<2>(&mut sound);
    sound[sound.len() - 1] / AS_LOUD
}

fn is_near(one: f32, other: f32) -> bool {
    (one / other - 1.0).abs() < 0.001
}

#[test]
fn quiet_sound_is_only_made_louder() {
    assert!(is_near(levelled(0.01), 0.014));
}

#[test]
fn loud_sound_rises_as_many_times_less_as_the_ratio_says() {
    let (one, twice) = (levelled(0.4), levelled(0.8));

    assert!(is_near(twice / one, 2f32.powf(0.25)), "{one} {twice}");
}

#[test]
fn around_the_threshold_the_rise_bends_without_a_step() {
    let levels: Vec<f32> = (0..100)
        .map(|step| levelled(0.02 + step as f32 * 0.002))
        .collect();

    let rises: Vec<f32> = levels.windows(2).map(|two| two[1] - two[0]).collect();

    assert!(rises.iter().all(|rise| *rise > 0.0));
    assert!(
        rises.windows(2).all(|two| (two[1] - two[0]).abs() < 0.0002),
        "{rises:?}"
    );
}

#[test]
fn sound_that_was_loud_is_let_go_slower_than_it_was_held_down() {
    let mut sound = vec![0.01 * AS_LOUD; 4 * RATE as usize];
    sound[..RATE as usize].fill(0.8 * AS_LOUD);
    let mut leveller = Leveller::new(RATE, &LEVELS);

    leveller.level::<2>(&mut sound);

    let after = |at: usize| sound[at] / AS_LOUD;
    let (just_after, later) = (after(RATE as usize + 200), after(sound.len() - 1));
    assert!(just_after < 0.005, "{just_after}");
    assert!(is_near(later, 0.014), "{later}");
}

#[test]
fn both_sides_are_held_down_alike() {
    let mut sound = [0.8 * AS_LOUD, 0.2 * AS_LOUD].repeat(RATE as usize);

    Leveller::new(RATE, &LEVELS).level::<2>(&mut sound);

    let [left, right] = sound[sound.len() - 2..] else {
        panic!("a pair")
    };
    assert!(is_near(left / right, 4.0));
}

#[test]
fn silence_stays_silent() {
    assert_eq!(levelled(0.0), 0.0);
}

#[test]
fn six_speakers_are_held_down_alike_and_as_far_as_two_would_be() {
    let two = levelled(0.4);
    let mut sound =
        [0.4 * AS_LOUD, 0.0, 0.4 * AS_LOUD, 0.0, 0.0, 0.1 * AS_LOUD].repeat(RATE as usize);

    Leveller::new(RATE, &LEVELS).level::<CINEMA>(&mut sound);

    let last = &sound[sound.len() - CINEMA..];
    assert!(is_near(last[0] / AS_LOUD, two), "{last:?}");
    assert!(is_near(last[2], last[0]));
    assert!(is_near(last[0] / last[5], 4.0));
}

#[test]
fn a_film_that_is_louder_than_most_is_as_loud_once_held_down() {
    let of = |before: f64, level: f32| {
        let mut sound = vec![level * AS_LOUD; 2 * RATE as usize];
        Leveller::new(RATE, &Levels { before, ..LEVELS }).level::<2>(&mut sound);
        sound[sound.len() - 1]
    };

    assert!(is_near(of(1.0, 0.2), of(0.5, 0.4)));
}

#[test]
fn nothing_is_louder_than_a_sample_can_be() {
    let louder = Levels {
        gain: 8.0,
        ..LEVELS
    };
    let wave = |at: usize| (at as f32 * 0.05).sin() * 0.05 * AS_LOUD;
    let mut sound: Vec<f32> = (0..RATE as usize)
        .map(|at| wave(at / CINEMA) * 10.0)
        .collect();

    Leveller::new(RATE, &louder).level::<CINEMA>(&mut sound);

    let loudest = sound
        .iter()
        .fold(0f32, |held, sample| held.max(sample.abs()));
    assert!(
        (0.8 * AS_LOUD..0.9 * AS_LOUD).contains(&loudest),
        "{loudest}"
    );
}
