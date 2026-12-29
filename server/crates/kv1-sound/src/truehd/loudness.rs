use super::MOST;
use super::layer::Layer;
use super::restart::Restart;
use crate::room::{AROUND_LEFT, AROUND_RIGHT, BASS, BEHIND, CENTER, Gain, LEFT, RIGHT};

type Row = [f64; MOST];

/// How loud each channel of a layer goes into the left and the right, where one of
/// the rooms the stream told of has as many.
pub(super) fn room(restart: &Restart, rooms: [u32; 2]) -> Option<Vec<Gain>> {
    let count = restart.mixed + 1;
    let gains = match count {
        1 => vec![CENTER],
        2 => vec![LEFT, RIGHT],
        _ => rooms
            .into_iter()
            .map(all_of)
            .find(|gains| gains.len() == count)?,
    };
    let places = restart.places[..count].iter();
    places.map(|place| gains.get(*place).copied()).collect()
}

fn all_of(room: u32) -> Vec<Gain> {
    const AROUND: &[Gain] = &[AROUND_LEFT, AROUND_RIGHT];
    const PLACES: [&[Gain]; 13] = [
        &[LEFT, RIGHT],
        &[CENTER],
        &[BASS],
        AROUND,
        AROUND,
        AROUND,
        AROUND,
        &[BEHIND],
        &[BEHIND],
        AROUND,
        AROUND,
        &[CENTER],
        &[BASS],
    ];
    let present = PLACES
        .iter()
        .enumerate()
        .filter(|(bit, _)| room >> bit & 1 == 1);
    present
        .flat_map(|(_, gains)| gains.iter().copied())
        .collect()
}

/// How much louder the stereo mix of a film has to be for its left to be as loud as
/// the left of the `whole` it is mixed from. `None` where a channel of the whole is
/// missing in it: some coders leave out all but the first two.
pub(super) fn louder(stereo: &Layer, whole: &Layer, rooms: [u32; 2]) -> Option<f64> {
    let gains = room(&whole.restart, rooms)?;
    let [one, other] = <[Row; 2]>::try_from(mixed(stereo)).ok()?;
    let sides = match stereo.restart.places[0] {
        0 => [one, other],
        _ => [other, one],
    };
    let shares = shares(&mixed(whole), &sides)?;
    let at = gains.iter().position(|gain| *gain == LEFT)?;
    let left = shares[at][0];
    let is_in_it = |(share, gain): (&[f64; 2], &Gain)| {
        *gain == BASS || share.iter().any(|side| *side > left / 10.0)
    };
    (left > 0.0 && shares.iter().zip(&gains).all(is_in_it)).then_some(1.0 / left)
}

// How much of each coded channel is in each one that comes out of a layer.
fn mixed(layer: &Layer) -> Vec<Row> {
    let count = layer.restart.mixed + 1;
    let mut rows = [[0.0; MOST]; MOST];
    for (at, row) in rows[..count].iter_mut().enumerate() {
        row[at] = 1.0;
    }
    for matrix in &layer.params.matrices {
        matrix.combine(&mut rows);
    }
    let up = layer.params.up.map(|up| f64::from(1u32 << up));
    let rows = rows[..count].iter().zip(up);
    rows.map(|(row, up)| row.map(|share| share * up)).collect()
}

// How much of each channel of the `whole` is in each of the `sides`, by what they
// are of the coded ones.
fn shares(whole: &[Row], sides: &[Row; 2]) -> Option<Vec<[f64; 2]>> {
    const NOTHING: f64 = 1e-6;
    let count = whole.len();
    let equation = |coded: usize| whole.iter().chain(sides).map(|row| row[coded]).collect();
    let mut equations: Vec<Vec<f64>> = (0..count).map(equation).collect();
    for at in 0..count {
        let size = |equation: &usize| equations[*equation][at].abs();
        let largest = (at..count).max_by(|one, other| size(one).total_cmp(&size(other)))?;
        equations.swap(at, largest);
        let much = equations[at][at];
        if much.abs() < NOTHING {
            return None;
        }
        let one: Vec<f64> = equations[at].iter().map(|share| share / much).collect();
        for equation in &mut equations {
            let much = equation[at];
            equation
                .iter_mut()
                .zip(&one)
                .for_each(|(share, one)| *share -= much * one);
        }
        equations[at] = one;
    }
    let solved = equations
        .iter()
        .map(|equation| [equation[count], equation[count + 1]]);
    Some(solved.collect())
}

#[cfg(test)]
mod tests;
