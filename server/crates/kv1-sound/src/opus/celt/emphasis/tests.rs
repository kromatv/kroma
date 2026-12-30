use super::*;

const EMPHASIS: f32 = 0.850_006_1;

fn heard(samples: &[f32]) -> Vec<f32> {
    let mut sound = Vec::new();
    Emphasis::default().take_away(samples, &mut sound);
    sound
}

#[test]
fn a_sample_is_heard_in_those_after_it_less_and_less() {
    let samples: Vec<f32> = (0..240).map(|at| ((at * at) % 97) as f32 - 48.0).collect();
    let mut last = 0.0;
    let one_by_one = samples.iter().map(|sample| {
        last = sample + EMPHASIS * last;
        last
    });

    let sound = heard(&samples);

    let furthest = one_by_one.zip(&sound).map(|(one, all)| (one - all).abs());
    assert_eq!(sound.len(), samples.len());
    assert!(furthest.fold(0.0, f32::max) < 1e-4);
}

#[test]
fn a_sound_that_ended_is_let_down_to_nothing() {
    let mut samples = [0.0; 480];
    samples[0] = 32_768.0;

    let sound = heard(&samples);

    assert!(sound[100] > 0.0);
    assert_eq!(sound[479], 0.0);
}

#[test]
fn what_is_damaged_is_no_louder_than_a_sound_can_be() {
    let mut samples = [1e12; 16];
    samples[8..].fill(-1e12);

    let sound = heard(&samples);

    assert_eq!(sound[..8], [4.0 * 32_768.0; 8]);
    assert_eq!(sound[8..], [-4.0 * 32_768.0; 8]);
}
