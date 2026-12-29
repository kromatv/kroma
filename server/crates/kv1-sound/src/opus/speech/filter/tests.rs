use super::super::book::{HIGH, LOW};
use super::super::outline;
use super::*;

// The filter by what an outline means: its lines are, by turns, where the sum and
// the difference of the filter and its mirrored self are nothing.
fn exact(lines: &[i32]) -> Vec<f64> {
    let whole = |first: usize, end: f64| {
        let mut terms = vec![1.0, end];
        for line in lines.iter().skip(first).step_by(2) {
            let cosine = (std::f64::consts::PI * f64::from(*line) / 32_768.0).cos();
            let at = |terms: &[f64], at: usize| terms.get(at).copied().unwrap_or(0.0);
            terms = (0..terms.len() + 2)
                .map(|nth| {
                    let before = |by: usize| nth.checked_sub(by).map_or(0.0, |nth| at(&terms, nth));
                    before(0) - 2.0 * cosine * before(1) + before(2)
                })
                .collect();
        }
        terms
    };
    let both = whole(0, 1.0).into_iter().zip(whole(1, -1.0));
    let taken = both.map(|(sum, apart)| -0.5 * (sum + apart) * 4096.0);
    taken.skip(1).take(lines.len()).collect()
}

#[test]
fn a_filter_has_the_lines_of_its_outline() {
    for (book, count) in [(&LOW, 10), (&HIGH, 16)] {
        for which in 0..32 {
            let lines = outline::read(book, which, &[0; 16]);

            let made = filter(&lines, count);

            for (taken, exact) in made.iter().zip(exact(&lines[..count])) {
                assert!(
                    (f64::from(*taken) - exact).abs() < 40.0,
                    "{which}: {taken} for {exact}"
                );
            }
            assert!(made[count..].iter().all(|taken| *taken == 0));
        }
    }
}

#[test]
fn an_outline_too_sharp_for_a_filter_is_made_softer() {
    let mut lines = [0; 16];
    let near = |(at, line): (usize, &mut i32)| *line = 100 + 20 * at as i32;
    lines[..10].iter_mut().enumerate().for_each(near);

    let made = filter(&lines, 10);

    assert!(is_steady(&made[..10]));
    assert!(made.iter().all(|taken| taken.abs() <= 32_768));
}

#[test]
fn a_filter_whose_sound_never_fades_is_not_steady() {
    assert!(is_steady(&[2000, 0, 0]));
    assert!(!is_steady(&[4096, 0, 0]));
    assert!(!is_steady(&[0, 0, -4200]));
    assert!(!is_steady(&[-3000, -4000, -4050]));
    assert!(!is_steady(&[-1684, 4090]));
}

#[test]
fn a_filter_far_too_strong_is_cut_to_what_fits() {
    let mut long = [0; 10];
    (long[1], long[9]) = (1 << 23, 1 << 30);

    let filter = shorten(&mut long);

    assert!(filter.contains(&i32::from(i16::MAX)), "{filter:?}");
    assert_eq!(long.map(|whole| whole >> 5), filter[..10]);
}
