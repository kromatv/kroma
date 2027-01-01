use crate::aac::highs::head::Cut;
use crate::aac::highs::slot::BANDS;

// From how many times the lowest band on the bands are made of two parts.
const TWO_PARTS: f32 = 2.2449;

/// Where the finest bands begin, and where the last ends.
pub(super) fn edges(cut: &Cut, rate: u32) -> Option<Vec<usize>> {
    let first = first(cut, rate)?;
    let last = last(cut, (first, rate));
    let most = if rate > 44_100 { 32 } else { 35 };
    if last <= first || last - first > most {
        return None;
    }
    let widths = if cut.scale == 0 {
        alike(last - first, cut.is_altered)
    } else {
        growing(first, last, cut)?
    };
    let mut edges = vec![first];
    for width in widths {
        edges.push(edges[edges.len() - 1] + width);
    }
    (edges.len() > 1 && edges.is_sorted_by(|before, after| before < after)).then_some(edges)
}

// The band nearest to `hertz`.
fn nearest(hertz: f32, rate: u32) -> f32 {
    (hertz * 2.0 * BANDS as f32 / rate as f32).round()
}

fn first(cut: &Cut, rate: u32) -> Option<usize> {
    const LOWEST: f32 = 4000.0;
    const FROM_THERE: [i8; 16] = [-4, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 9, 11, 13, 16, 20];
    let more = FROM_THERE.get(usize::from(cut.first))?;
    Some((nearest(LOWEST, rate) as usize).saturating_add_signed(isize::from(*more)))
}

fn last(cut: &Cut, (first, rate): (usize, u32)) -> usize {
    const LOWEST: f32 = 8000.0;
    const STEPS: usize = 13;
    match cut.last {
        14 => BANDS.min(2 * first),
        15 => BANDS.min(3 * first),
        last => {
            let lowest = nearest(LOWEST, rate);
            let steps = widths((lowest, BANDS as f32), STEPS);
            let more: usize = steps.iter().take(last.into()).sum();
            BANDS.min(lowest as usize + more)
        }
    }
}

// As many of one or two as there is room for. What is left over goes to the last, or is
// taken from the first ones.
fn alike(room: usize, are_double: bool) -> Vec<usize> {
    let width = if are_double { 2 } else { 1 };
    let count = if are_double {
        2 * (room as f32 / 4.0).round() as usize
    } else {
        2 * (room / 2)
    };
    let mut widths = vec![width; count];
    let taken = (count * width).saturating_sub(room);
    let left = room.saturating_sub(count * width);
    widths.iter_mut().take(taken).for_each(|width| *width -= 1);
    widths
        .iter_mut()
        .rev()
        .take(left)
        .for_each(|width| *width += 1);
    widths
}

// Each wider than the one below it.
fn growing(first: usize, last: usize, cut: &Cut) -> Option<Vec<usize>> {
    const AN_OCTAVE: [f32; 3] = [12.0, 10.0, 8.0];
    const WIDER: f32 = 1.3;
    let an_octave = AN_OCTAVE[usize::from(cut.scale) - 1];
    let has_two = last as f32 / first as f32 > TWO_PARTS;
    let middle = if has_two { 2 * first } else { last };
    let part = |from: usize, to: usize, warp: f32| {
        let (from, to) = (from as f32, to as f32);
        let count = 2 * (an_octave * (to / from).log2() / (2.0 * warp)).round() as usize;
        widths((from, to), count)
    };
    let mut low = part(first, middle, 1.0);
    let widest = *low.last()?;
    if has_two {
        let high = part(middle, last, if cut.is_altered { WIDER } else { 1.0 });
        low.extend(no_narrower(high, widest));
    }
    Some(low)
}

fn no_narrower(mut widths: Vec<usize>, than: usize) -> Vec<usize> {
    if let [first, .., last] = &mut widths[..]
        && *first < than
    {
        let more = (than - *first).min((*last - *first) / 2);
        *first += more;
        *last -= more;
        widths.sort_unstable();
    }
    widths
}

// How wide `count` bands are, each as many times wider than the one before, the narrow
// ones first.
fn widths((from, to): (f32, f32), count: usize) -> Vec<usize> {
    let edge = |at: usize| (from * (to / from).powf(at as f32 / count as f32)).round() as usize;
    let mut widths: Vec<usize> = (0..count).map(|at| edge(at + 1) - edge(at)).collect();
    widths.sort_unstable();
    widths
}
