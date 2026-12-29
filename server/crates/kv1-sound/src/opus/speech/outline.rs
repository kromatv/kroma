use super::book::Book;
use super::fixed::{part, root, rounded};

const ALL: i32 = 1 << 15;
const TRIES: usize = 20;

/// The lines of the spectrum of a frame, from low to high, as parts of 32768.
pub(super) type Outline = [i32; 16];

/// The outline at `which`, with the changes a frame makes to it.
pub(super) fn read(book: &Book, which: usize, changes: &[i32; 16]) -> Outline {
    let mut lines = [0; 16];
    let base = book.outlines[which];
    for (line, base) in lines.iter_mut().zip(base) {
        *line = i32::from(*base) << 7;
    }
    let lines_read = &mut lines[..base.len()];
    let weights = weights(lines_read);
    let changes = passed_down(book, which, changes);
    for ((line, change), weight) in lines_read.iter_mut().zip(changes).zip(weights) {
        *line = (*line + (change << 14) / root(weight << 16)).clamp(0, ALL - 1);
    }
    keep_apart(lines_read, book.apart);
    lines
}

/// The outline that many quarters of the way from one to the other.
pub(super) fn between(from: &Outline, to: &Outline, quarters: i32) -> Outline {
    std::array::from_fn(|at| from[at] + ((quarters * (to[at] - from[at])) >> 2))
}

// The change of each line, with a part of the change of the one above it.
fn passed_down(book: &Book, which: usize, changes: &[i32; 16]) -> [i32; 16] {
    const LESS: i32 = 102;
    let mut passed = [0; 16];
    let mut above = 0;
    let count = book.outlines[which].len();
    for at in (0..count).rev() {
        let choice = book.choices[which][at / 2] >> (4 * (at % 2)) & 1;
        let taken = book.passed[usize::from(choice)].get(at).copied();
        let from_above = (above * i32::from(taken.unwrap_or(0))) >> 8;
        let change = (changes[at] << 10) - changes[at].signum() * LESS;
        above = from_above + part(change, book.step);
        passed[at] = above;
    }
    passed
}

// A line that has others near it is heard the more.
fn weights(lines: &[i32]) -> [i32; 16] {
    let near = |below: i32, above: i32| (1 << 17) / (above - below).max(1);
    std::array::from_fn(|at| {
        let Some(line) = lines.get(at) else { return 0 };
        let below = at.checked_sub(1).map_or(0, |below| lines[below]);
        let above = lines.get(at + 1).copied().unwrap_or(ALL);
        (near(below, *line) + near(*line, above)).min(i32::from(i16::MAX))
    })
}

fn keep_apart(lines: &mut [i32], apart: &[i32]) {
    for _ in 0..TRIES {
        let Some(at) = nearest(lines, apart) else {
            return;
        };
        let count = lines.len();
        if at == 0 {
            lines[0] = apart[0];
        } else if at == count {
            lines[count - 1] = ALL - apart[count];
        } else {
            let half = apart[at] >> 1;
            let least = apart[..at].iter().sum::<i32>() + half;
            let most = ALL - apart[at + 1..].iter().sum::<i32>() - half;
            let middle = rounded(lines[at - 1] + lines[at], 1).clamp(least, most);
            lines[at - 1] = middle - half;
            lines[at] = lines[at - 1] + apart[at];
        }
    }
    put_apart(lines, apart);
}

// The first of the gaps that are the most too small, if one is.
fn nearest(lines: &[i32], apart: &[i32]) -> Option<usize> {
    let ends = |at: usize| (at.checked_sub(1).map_or(0, |at| lines[at]), lines.get(at));
    let gaps = (0..=lines.len()).map(|at| {
        let (below, above) = ends(at);
        above.copied().unwrap_or(ALL) - below - apart[at]
    });
    let (at, gap) = gaps.enumerate().min_by_key(|(_, gap)| *gap)?;
    (gap < 0).then_some(at)
}

fn put_apart(lines: &mut [i32], apart: &[i32]) {
    let last = lines.len() - 1;
    lines.sort_unstable();
    lines[0] = lines[0].max(apart[0]);
    for at in 1..=last {
        let least = (lines[at - 1] + apart[at]).min(i32::from(i16::MAX));
        lines[at] = lines[at].max(least);
    }
    lines[last] = lines[last].min(ALL - apart[last + 1]);
    for at in (0..last).rev() {
        lines[at] = lines[at].min(lines[at + 1] - apart[at + 1]);
    }
}

#[cfg(test)]
mod tests;
