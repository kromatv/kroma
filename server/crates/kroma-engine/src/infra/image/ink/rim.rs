use super::sheet::{Dot, Sheet};
use super::Ground;

const SOLID: f32 = 0.5;
const WIDEST: usize = 3;
const RIMS_ACROSS: usize = 250;
const AROUND: [((isize, isize), f32); 8] = [
    ((-1, 0), 1.0),
    ((1, 0), 1.0),
    ((0, -1), 1.0),
    ((0, 1), 1.0),
    ((-1, -1), 1.4),
    ((1, -1), 1.4),
    ((-1, 1), 1.4),
    ((1, 1), 1.4),
];

pub(super) fn rim(sheet: &Sheet) -> Vec<f32> {
    if sheet.ground == Ground::Dark {
        return vec![0.0; sheet.dots.len()];
    }
    let down = sheet.dots.len() / sheet.width;
    let steps = (sheet.width.max(down * WIDEST) / RIMS_ACROSS).max(1);
    let outside = steps as f32 + 1.0;
    let clear = |ink: f32| if ink > SOLID { 0.0 } else { outside };
    let mut left: Vec<f32> = sheet.dots.iter().map(|dot| clear(dot.ink)).collect();
    for _ in 0..=steps {
        let nearer = |at: usize| {
            let from = AROUND.map(|(step, far)| {
                sheet.beside(at, step).map_or(outside, |there| left[there]) - far
            });
            from.into_iter().fold(left[at], f32::max)
        };
        left = (0..left.len()).map(nearer).collect();
    }
    let edge = |(left, dot): (f32, &Dot)| left.min(1.0) * (dot.ink / SOLID).min(1.0);
    left.into_iter().zip(&sheet.dots).map(edge).collect()
}
