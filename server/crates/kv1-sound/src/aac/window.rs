use super::{LINES, SHORT};

const BLOCKS: usize = LINES / SHORT;
/// Where the middle of the first short block of the next frame begins, among the
/// samples of this one.
pub(super) const NEXT_SHORT: usize = LINES + (LINES - SHORT) / 2 + SHORT / 2;
// How many times more than just before a sound has to change to begin anew, and
// what is too quiet to begin at all.
const SUDDEN: f32 = 10.0;
const FAINT: f32 = 128.0 * 900.0;

/// The shape one frame is cut out of the sound with.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Window {
    Long = 0,
    Start = 1,
    Short = 2,
    Stop = 3,
}

/// Chooses short blocks where a sound begins, so that nothing of it is heard
/// before.
pub(super) struct Chooser {
    before: Window,
    coming: Option<usize>,
    calm: [f32; 2],
}

impl Default for Chooser {
    fn default() -> Self {
        Self {
            before: Window::Long,
            coming: None,
            calm: [1000.0; 2],
        }
    }
}

impl Chooser {
    /// The window of a frame and how many of its blocks go together. `next` is
    /// what follows each channel's own samples, one sample before it included.
    pub(super) fn choose<'s>(
        &mut self,
        next: impl Iterator<Item = &'s [f32]>,
    ) -> (Window, Vec<usize>) {
        let now = self.coming.take();
        self.coming = self.beginning(next);
        let window = match (self.before, self.coming) {
            _ if now.is_some() => Window::Short,
            (Window::Start, _) | (Window::Short, Some(_)) => Window::Short,
            (Window::Short, None) => Window::Stop,
            (_, Some(_)) => Window::Start,
            (_, None) => Window::Long,
        };
        self.before = window;
        (
            window,
            if window == Window::Short {
                groups(now)
            } else {
                vec![1]
            },
        )
    }

    // The block a sound begins in, the earliest of both sides.
    fn beginning<'s>(&mut self, sides: impl Iterator<Item = &'s [f32]>) -> Option<usize> {
        let mut found: Option<usize> = None;
        for (side, calm) in sides.zip(&mut self.calm) {
            for block in 0..BLOCKS {
                let moved = movement(&side[block * SHORT..=(block + 1) * SHORT]);
                if moved > SUDDEN * *calm && moved > FAINT {
                    found = Some(found.map_or(block, |first| first.min(block)));
                }
                *calm = *calm * 0.7 + moved * 0.3;
            }
        }
        found
    }
}

fn groups(beginning: Option<usize>) -> Vec<usize> {
    match beginning {
        None | Some(0) => vec![1, 2, 5],
        Some(1) => vec![1, 1, 2, 4],
        Some(2) => vec![2, 1, 5],
        Some(block @ 3..=6) => vec![2, block - 2, 1, 7 - block],
        Some(_) => vec![3, 4, 1],
    }
}

fn movement(samples: &[f32]) -> f32 {
    let mut sums = [0f32; 8];
    let runs = samples
        .as_chunks::<8>()
        .0
        .iter()
        .zip(samples[1..].as_chunks::<8>().0);
    for (some, next) in runs {
        for (sum, (one, after)) in sums.iter_mut().zip(some.iter().zip(next)) {
            *sum += (after - one) * (after - one);
        }
    }
    sums.iter().sum::<f32>() + 1.0
}
