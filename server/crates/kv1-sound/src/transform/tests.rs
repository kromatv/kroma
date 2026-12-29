use super::*;

fn samples(count: usize) -> Vec<f32> {
    (0..count)
        .map(|at| ((at * 7919) % 1000) as f32 / 500.0 - 1.0)
        .collect()
}

fn by_definition(samples: &[f32], line: usize) -> f64 {
    let step = PI / samples.len() as f64;
    let wave = |at: usize| (step * (at as f64 + 0.5) * (line as f64 + 0.5)).cos();
    samples
        .iter()
        .enumerate()
        .map(|(at, sample)| f64::from(*sample) * wave(at))
        .sum()
}

#[test]
fn every_line_is_twice_the_one_of_the_definition() {
    for count in [120, 128, 240, 256, 480, 960, 1024] {
        let samples = samples(count);
        let mut lines = vec![0.0; count];

        Cosine::new(count).turn(&samples, &mut lines);

        for (at, line) in lines.iter().enumerate() {
            let expected = 2.0 * by_definition(&samples, at);
            assert!(
                (expected - f64::from(*line)).abs() < 0.002,
                "{count} {at} {expected} {line}"
            );
        }
    }
}
