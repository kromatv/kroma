//! Which songs of a list the sound of a film holds, and where. Both are items of
//! the Chromaprint algorithm the public AcoustID database keeps. A song is told
//! from the others of its film alone, so it is recognised under dialogue too.

use std::ops::Range;

use crate::span::Span;

/// How long one item of a fingerprint lasts.
pub const ITEM_MS: f64 = 4096.0 * 1000.0 / 3.0 / 11025.0;

/// A song is known by one item in this many: those between tell little more.
pub const EVERY: usize = 4;

const BLOCK: usize = 16;
const KEPT: usize = BLOCK / EVERY;
const READS: [Read; 2] = [
    Read { blocks: 8, most_errors: 160 },
    Read { blocks: 4, most_errors: 136 },
];
const LEAST_CHANGE: u32 = 2 * BLOCK as u32;
const UNLIKE: u32 = 16 * KEPT as u32;
const MOST_ERRORS_AT_AN_END: u32 = 47;
const LEAST_BLOCKS: usize = 4;
// How many wrong bits a song may have at its nearest, by how many blocks were heard.
const SURE_FROM: [(usize, u32); 3] = [(LEAST_BLOCKS, 100), (7, 150), (10, 160)];
const PAUSE_BLOCKS: usize = 8;
const MOST_UNHEARD: usize = 15;

// How many blocks are compared together, and how many of a block's 512 bits may be
// wrong on average: a shorter stretch has to be closer.
#[derive(Clone, Copy)]
struct Read {
    blocks: usize,
    most_errors: u32,
}

/// A song to look for: one item in [`EVERY`] of its beginning, and how long the whole
/// lasts.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Song {
    pub items: Vec<u32>,
    pub length_ms: u64,
}

/// A song that is in the film, by the number it was looked for under.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Found {
    pub number: usize,
    pub at: Span,
}

/// The sound of one film, in which songs are looked for one after the other.
pub struct Listening<'f> {
    film: &'f [u32],
    changes: Vec<u32>,
    best: Vec<Option<Hit>>,
}

#[derive(Debug, Clone, Copy)]
struct Hit {
    number: usize,
    errors: u32,
    unheard: usize,
}

struct Blocks<'s> {
    items: &'s [[u32; KEPT]],
    unheard: usize,
}

impl<'f> Listening<'f> {
    pub fn to(film: &'f [u32]) -> Self {
        let moved = film.windows(2).map(|pair| (pair[0] ^ pair[1]).count_ones());
        let changes = [0, 0].into_iter().chain(moved).scan(0, |sum, bits| {
            *sum += bits;
            Some(*sum)
        });
        Self {
            film,
            changes: changes.collect(),
            best: vec![None; film.len().div_ceil(BLOCK)],
        }
    }

    /// Looks for `song` through the whole film, under `number`.
    pub fn look_for(&mut self, number: usize, song: &Song) {
        let items = song.items.as_chunks().0;
        let lasts = (song.length_ms as f64 / ITEM_MS) as usize / BLOCK;
        let song = Blocks {
            items,
            unheard: lasts.saturating_sub(items.len()).min(MOST_UNHEARD),
        };
        let before = (items.len() * BLOCK) as isize;
        for from in -before..self.film.len() as isize {
            self.compare(number, &song, from);
        }
    }

    // `from` is the item of the film the song would begin at, before the film where
    // its beginning is cut.
    fn compare(&mut self, number: usize, song: &Blocks<'_>, from: isize) {
        let cut = (-from).max(0).cast_unsigned().div_ceil(BLOCK);
        let begins = from + (cut * BLOCK).cast_signed();
        let Some(film) = self.film.get(begins.cast_unsigned()..) else {
            return;
        };
        let begins = begins.cast_unsigned();
        let played = song.items.iter().skip(cut);
        let errors: Vec<u32> = film
            .as_chunks()
            .0
            .iter()
            .zip(played)
            .enumerate()
            .map(|(at, (heard, played))| self.errors(begins + at * BLOCK, heard, played))
            .collect();
        for read in READS {
            for (blocks, mean) in near(&errors, read) {
                let to_end = cut + blocks.end == song.items.len();
                let hit = Hit {
                    number,
                    errors: mean,
                    unheard: if to_end { song.unheard } else { 0 },
                };
                self.keep(begins + blocks.start * BLOCK..begins + blocks.end * BLOCK, hit);
            }
        }
    }

    // Silence and a held note are alike in every song, so they say nothing.
    fn errors(&self, at: usize, heard: &[u32; BLOCK], played: &[u32; KEPT]) -> u32 {
        if self.changes[at + BLOCK] - self.changes[at] < LEAST_CHANGE {
            return UNLIKE;
        }
        heard.iter().step_by(EVERY).zip(played).map(|(a, b)| (a ^ b).count_ones()).sum()
    }

    fn keep(&mut self, items: Range<usize>, hit: Hit) {
        for best in &mut self.best[items.start.div_ceil(BLOCK)..items.end / BLOCK] {
            if best.is_none_or(|known| hit.errors < known.errors) {
                *best = Some(hit);
            }
        }
    }

    /// Every song that was found, in the order of the film. Two never overlap: where
    /// several were near, the nearest is the one.
    pub fn found(self) -> Vec<Found> {
        let long = runs(&self.best).into_iter().filter(|run| run.blocks.len() >= LEAST_BLOCKS);
        let mut runs: Vec<Run> = Vec::new();
        for run in long {
            match runs.last_mut() {
                Some(last) if last.goes_on_in(&run) => {
                    last.heard += run.heard;
                    last.errors = last.errors.min(run.errors);
                    last.blocks.end = run.blocks.end;
                    last.unheard = run.unheard;
                }
                _ => runs.push(run),
            }
        }
        runs.retain(Run::is_sure);
        let next = runs.iter().skip(1).map(|run| run.blocks.start);
        let ends = next.chain([self.best.len()]);
        runs.iter().zip(ends).map(|(run, next)| run.found(next)).collect()
    }
}

// `heard` is how many of its blocks were found, `errors` those of the nearest.
struct Run {
    number: usize,
    blocks: Range<usize>,
    unheard: usize,
    heard: usize,
    errors: u32,
}

impl Run {
    // A drone or a beat is alike in many songs for a few seconds.
    fn is_sure(&self) -> bool {
        SURE_FROM.iter().any(|&(heard, most)| self.heard >= heard && self.errors <= most)
    }

    fn goes_on_in(&self, next: &Run) -> bool {
        self.number == next.number
            && next.blocks.start - self.blocks.end <= PAUSE_BLOCKS.max(self.unheard)
    }

    fn found(&self, next: usize) -> Found {
        let end = (self.blocks.end + self.unheard).min(next);
        let ms = |block: usize| ((block * BLOCK) as f64 * ITEM_MS).round() as u64;
        Found {
            number: self.number,
            at: Span {
                from_ms: ms(self.blocks.start),
                to_ms: ms(end),
            },
        }
    }
}

fn runs(best: &[Option<Hit>]) -> Vec<Run> {
    let mut out: Vec<Run> = Vec::new();
    for (at, hit) in best.iter().enumerate().filter_map(|(at, hit)| hit.map(|hit| (at, hit))) {
        match out.last_mut() {
            Some(last) if last.number == hit.number && last.blocks.end == at => {
                last.blocks.end = at + 1;
                last.unheard = hit.unheard;
                last.heard += 1;
                last.errors = last.errors.min(hit.errors);
            }
            _ => out.push(Run {
                number: hit.number,
                blocks: at..at + 1,
                unheard: hit.unheard,
                heard: 1,
                errors: hit.errors,
            }),
        }
    }
    out
}

// The stretches of `errors` that are near enough, without what each begins and ends
// with that is not, and the mean of each.
fn near(errors: &[u32], read: Read) -> impl Iterator<Item = (Range<usize>, u32)> {
    let wide = read.blocks as u32;
    let bits = |read: &[u32]| read.iter().sum::<u32>() * EVERY as u32;
    let means = errors.windows(read.blocks).map(move |read| bits(read) / wide);
    let near = means.enumerate().filter(move |&(_, mean)| mean <= read.most_errors);
    near.filter_map(move |(at, mean)| {
        let alike = |&errors: &u32| errors <= MOST_ERRORS_AT_AN_END;
        let stretch = &errors[at..at + read.blocks];
        let begins = stretch.iter().position(alike)?;
        let ends = stretch.iter().rposition(alike)?;
        Some((at + begins..at + ends + 1, mean))
    })
}

#[cfg(test)]
mod tests;
