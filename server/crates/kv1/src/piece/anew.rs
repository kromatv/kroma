use super::{Piece, Share};
use crate::fragment::Coded;
use crate::track::{PICTURE, Sample};

/// A picture drawn anew, and whether a decoder can begin with it.
pub(crate) type Drawn<'a> = (bool, &'a [u8]);

impl Piece {
    /// When each of the pictures is shown that are before the one it begins with, which
    /// lean on what comes before the piece, and when each of the others is.
    pub(crate) fn early_and_late(&self) -> (Vec<i64>, Vec<i64>) {
        let times = self.pictures.iter().map(|sample| sample.time);
        times.partition(|time| *time < self.first())
    }

    fn first(&self) -> i64 {
        self.pictures.first().map_or(0, |first| first.time)
    }

    /// Leaves out the early ones.
    pub(crate) fn begin_late(&mut self, timing: (Option<i64>, i64)) {
        let first = self.first();
        self.pictures.retain(|sample| sample.time >= first);
        self.time(timing);
    }

    /// Leaves out all but the early ones and the first, which is shown a little sooner
    /// for another one to be shown in its place. Answers which share of the piece that
    /// is, where there are any. A picture is decoded `wait` before it is shown.
    pub(crate) fn end_early(&mut self, wait: i64) -> Option<Share> {
        let first = self.first();
        let last = self.early_and_late().0.into_iter().max()?;
        self.pictures.retain(|sample| sample.time <= first);
        self.pictures[0].time = first - (first - last) / 2;
        self.time((Some(first), wait));
        Some(Share {
            sounds: vec![0..0; self.sounds.len()],
            ..self.all()
        })
    }

    /// Puts `drawn`, each shown at one of `times` after the other, in place of its
    /// pictures.
    pub(crate) fn draw_anew(
        &mut self,
        drawn: &[Drawn<'_>],
        (times, timing): (&[i64], (Option<i64>, i64)),
    ) {
        let mut at = 0;
        let samples = drawn.iter().zip(times).map(|((is_key, bytes), time)| {
            let len = bytes.len();
            at += len;
            Sample {
                of: PICTURE,
                time: *time,
                is_key: *is_key,
                at: at - len,
                len,
            }
        });
        self.pictures = samples.collect();
        self.made = Some(
            drawn
                .iter()
                .flat_map(|(_, bytes)| *bytes)
                .copied()
                .collect(),
        );
        self.coded = Coded::Anew;
        self.time(timing);
    }
}
