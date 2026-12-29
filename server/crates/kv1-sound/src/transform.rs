use std::f64::consts::PI;

use odd::Odd;

mod odd;

/// How many points are turned at once.
const TOGETHER: usize = 4;

/// The cosine transform (DCT-IV) of a power of two of lines, 32 or more, or of
/// 15 times one, 120 or more. Each line is worth twice what the definition says.
/// The Dolby and Opus readers and the AAC coder turn on it.
pub(crate) struct Cosine {
    first: Vec<[Points; 3]>,
    passes: Vec<Vec<[Points; 3]>>,
    odd: Option<Odd>,
    turns: Vec<Points>,
    from: Plane,
    to: Plane,
}

#[derive(Clone, Copy)]
struct Points {
    re: Lane,
    im: Lane,
}

type Lane = [f32; TOGETHER];

// Points kept as two runs of numbers, which the processor reads several at once.
struct Plane {
    re: Vec<f32>,
    im: Vec<f32>,
}

#[inline(always)]
fn each(one: Lane, other: Lane, how: impl Fn(f32, f32) -> f32) -> Lane {
    std::array::from_fn(|at| how(one[at], other[at]))
}

impl Points {
    fn at(angles: [f64; TOGETHER]) -> Self {
        Self {
            re: angles.map(|angle| angle.cos() as f32),
            im: angles.map(|angle| angle.sin() as f32),
        }
    }

    #[inline(always)]
    fn plus(self, other: Self) -> Self {
        let plus = |one, other| one + other;
        Self {
            re: each(self.re, other.re, plus),
            im: each(self.im, other.im, plus),
        }
    }

    #[inline(always)]
    fn minus(self, other: Self) -> Self {
        let minus = |one, other| one - other;
        Self {
            re: each(self.re, other.re, minus),
            im: each(self.im, other.im, minus),
        }
    }

    #[inline(always)]
    fn turned(self, by: Self) -> Self {
        let times = |one, other| each(one, other, |one, other| one * other);
        Self {
            re: each(
                times(self.re, by.re),
                times(self.im, by.im),
                |one, other| one - other,
            ),
            im: each(
                times(self.re, by.im),
                times(self.im, by.re),
                |one, other| one + other,
            ),
        }
    }

    #[inline(always)]
    fn times(self, by: f32) -> Self {
        Self {
            re: self.re.map(|re| re * by),
            im: self.im.map(|im| im * by),
        }
    }

    #[inline(always)]
    fn turned_a_quarter(self) -> Self {
        Self {
            re: self.im.map(|im| -im),
            im: self.re,
        }
    }
}

impl Plane {
    fn of(points: usize) -> Self {
        Self {
            re: vec![0.0; points],
            im: vec![0.0; points],
        }
    }

    #[inline(always)]
    fn read(&self, at: usize) -> Points {
        let lane = |run: &[f32]| {
            let run = &run[at..][..TOGETHER];
            std::array::from_fn(|lane| run[lane])
        };
        Points {
            re: lane(&self.re),
            im: lane(&self.im),
        }
    }

    #[inline(always)]
    fn write(&mut self, at: usize, points: Points) {
        self.re[at..][..TOGETHER].copy_from_slice(&points.re);
        self.im[at..][..TOGETHER].copy_from_slice(&points.im);
    }
}

impl Cosine {
    pub(crate) fn new(lines: usize) -> Self {
        let points = lines / 2;
        let turn = |k: usize| -PI * (8 * k + 1) as f64 / (8 * lines) as f64;
        let turns = (0..points).step_by(TOGETHER);
        let sizes = std::iter::successors(Some(points / 4), |size| Some(size / 4));
        let sizes: Vec<usize> = sizes.take_while(|size| size % 4 == 0).collect();
        Self {
            first: (0..points / 4)
                .step_by(TOGETHER)
                .map(|at| spread(at.min(points / 4 - TOGETHER), points))
                .collect(),
            odd: Odd::of(points >> (2 * (sizes.len() + 1))),
            passes: sizes.into_iter().map(pass).collect(),
            turns: turns
                .map(|k| Points::at(std::array::from_fn(|lane| turn(k + lane))))
                .collect(),
            from: Plane::of(points),
            to: Plane::of(points),
        }
    }

    /// The lines of `samples`, as many as there are of them.
    #[inline]
    pub(crate) fn turn(&mut self, samples: &[f32], lines: &mut [f32]) {
        let last = lines.len() - 1;
        for (at, turns) in self.turns.iter().enumerate() {
            let at = at * TOGETHER;
            let first: &[f32] = &samples[2 * at..][..2 * TOGETHER];
            let end: &[f32] = &samples[last + 1 - 2 * (at + TOGETHER)..][..2 * TOGETHER];
            let re = std::array::from_fn(|lane| first[2 * lane]);
            let im = std::array::from_fn(|lane| end[2 * TOGETHER - 1 - 2 * lane]);
            self.from.write(at, Points { re, im }.turned(*turns));
        }
        self.run();
        for (at, turns) in self.turns.iter().enumerate() {
            let at = at * TOGETHER;
            let points = self.from.read(at).turned(*turns);
            for lane in 0..TOGETHER {
                lines[2 * (at + lane)] = 2.0 * points.re[lane];
                lines[last - 2 * (at + lane)] = -2.0 * points.im[lane];
            }
        }
    }

    fn run(&mut self) {
        by_fours_first(&self.first, &self.from, &mut self.to);
        std::mem::swap(&mut self.from, &mut self.to);
        let mut stride = 4;
        for pass in &self.passes {
            by_parts(pass, (&self.from, &mut self.to), by_fours);
            std::mem::swap(&mut self.from, &mut self.to);
            stride *= 4;
        }
        if let Some(odd) = &self.odd {
            odd.run(&mut self.from, &mut self.to);
            stride *= odd::POINTS;
        }
        if stride < self.from.re.len() {
            by_twos(&self.from.re, &mut self.to.re);
            by_twos(&self.from.im, &mut self.to.im);
            std::mem::swap(&mut self.from, &mut self.to);
        }
    }
}

// The turns of a pass over `size` points, each the same for all it turns: those
// of every part but the first, which is not turned.
fn pass<const TURNED: usize>(size: usize) -> Vec<[Points; TURNED]> {
    let turn = |at: usize| Points::at([-2.0 * PI * at as f64 / size as f64; TOGETHER]);
    (0..size / (TURNED + 1))
        .map(|at| std::array::from_fn(|part| turn((part + 1) * at)))
        .collect()
}

// The turns of the first pass for the points from `at`, each its own.
fn spread(at: usize, size: usize) -> [Points; 3] {
    let turn = |at: usize| -2.0 * PI * at as f64 / size as f64;
    let turns = |times| Points::at(std::array::from_fn(|lane| turn(times * (at + lane))));
    [turns(1), turns(2), turns(3)]
}

// The four points made of each four come one after another. Where the quarter
// is no whole number of lanes, the last lane goes over some points again.
fn by_fours_first(turns: &[[Points; 3]], from: &Plane, to: &mut Plane) {
    let quarter = from.re.len() / 4;
    let re = to.re.as_chunks_mut::<{ 4 * TOGETHER }>().0.iter_mut();
    let runs = re.zip(to.im.as_chunks_mut::<{ 4 * TOGETHER }>().0);
    let (whole, last) = turns.split_at(quarter / TOGETHER);
    for (at, (turns, run)) in whole.iter().zip(runs).enumerate() {
        four_first(turns, (from, at * TOGETHER), run);
    }
    if let (Some(turns), Some(re), Some(im)) =
        (last.first(), to.re.last_chunk_mut(), to.im.last_chunk_mut())
    {
        four_first(turns, (from, quarter - TOGETHER), (re, im));
    }
}

type Run = [f32; 4 * TOGETHER];

#[inline(always)]
fn four_first(turns: &[Points; 3], (from, at): (&Plane, usize), (re, im): (&mut Run, &mut Run)) {
    let quarter = from.re.len() / 4;
    let points = by_fours(
        turns,
        std::array::from_fn(|part| from.read(at + part * quarter)),
    );
    for lane in 0..TOGETHER {
        for (part, points) in points.iter().enumerate() {
            re[lane * 4 + part] = points.re[lane];
            im[lane * 4 + part] = points.im[lane];
        }
    }
}

// Points a part of all of them away from each other are turned together, by
// turns that are the same for a whole stride of them.
#[inline(always)]
fn by_parts<Turns, const PARTS: usize>(
    turns: &[Turns],
    (from, to): (&Plane, &mut Plane),
    butterflies: impl Fn(&Turns, [Points; PARTS]) -> [Points; PARTS],
) {
    let part_of_all = from.re.len() / PARTS;
    let stride = part_of_all / turns.len();
    for (at, turns) in turns.iter().enumerate() {
        for k in (at * stride..(at + 1) * stride).step_by(TOGETHER) {
            let points = std::array::from_fn(|part| from.read(k + part * part_of_all));
            for (part, points) in butterflies(turns, points).into_iter().enumerate() {
                to.write(k + ((PARTS - 1) * at + part) * stride, points);
            }
        }
    }
}

#[inline(always)]
fn by_fours(turns: &[Points; 3], [a, b, c, d]: [Points; 4]) -> [Points; 4] {
    let (sum, apart) = (a.plus(c), a.minus(c));
    let (other_sum, other_apart) = (b.plus(d), b.minus(d).turned_a_quarter());
    [
        sum.plus(other_sum),
        apart.minus(other_apart).turned(turns[0]),
        sum.minus(other_sum).turned(turns[1]),
        apart.plus(other_apart).turned(turns[2]),
    ]
}

fn by_twos(from: &[f32], to: &mut [f32]) {
    let half = from.len() / 2;
    let (sums, apart) = to.split_at_mut(half);
    let pairs = from[..half].iter().zip(&from[half..]);
    for ((one, other), (sum, apart)) in pairs.zip(sums.iter_mut().zip(apart)) {
        *sum = one + other;
        *apart = one - other;
    }
}

#[cfg(test)]
mod tests;
