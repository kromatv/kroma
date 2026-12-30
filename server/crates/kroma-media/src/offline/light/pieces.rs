//! Where a film is cut for several pieces of it to be made light at once.

use std::path::Path;
use std::process::Command;

use kv1::Film;

use crate::hls::Light;
use crate::input;

const FIRST_LASTS: f64 = 8.0;
const EACH_LASTS: f64 = 30.0;
const READ_PAST_THE_END: f64 = 1.0;
const HALF_A_MILLISECOND: f64 = 0.0005;

/// A piece of a film, in seconds on the clock of its file: the pictures shown
/// from the one the film can be begun with at `from`, or from the first of all, to
/// the one at `to`, or to the last.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(in crate::offline) struct Piece {
    from: Option<f64>,
    to: Option<f64>,
}

impl Piece {
    pub(super) fn between(from: f64, to: Option<f64>) -> Self {
        Self { from: Some(from), to }
    }

    /// How many seconds it lasts, or None for the last one, whose end is not known.
    pub(super) fn lasts(self) -> Option<f64> {
        Some(self.to? - self.from.unwrap_or_default())
    }

    /// The program that draws it of `film` as `light` says, up to where it writes it.
    pub(super) fn drawn(self, film: &Path, light: &Light) -> Command {
        let mut cmd = Command::new("ffmpeg");
        cmd.args(["-y", "-v", "error", "-nostdin"])
            .args(light.input_args())
            .args(self.input_args())
            .args(input::file(film))
            .args(["-map", "0:v:0", "-fps_mode", "passthrough"])
            .args(light.output_args(self.filter()))
            .args(["-movflags", "frag_keyframe+default_base_moof+delay_moov+frag_discont"])
            .args(["-f", "mp4"]);
        cmd
    }

    /// The args that go before `-i`. More is read than the piece shows: some of its
    /// last pictures come in the file after the first one of the next.
    fn input_args(self) -> Vec<String> {
        let mut args = ["-copyts", "-seek_timestamp", "1"].map(str::to_owned).to_vec();
        let ends = self.to.map(|to| to + READ_PAST_THE_END);
        for (flag, time) in [("-ss", self.from), ("-to", ends)] {
            args.extend(time.into_iter().flat_map(|time| [flag.to_owned(), format!("{time:.3}")]));
        }
        args
    }

    /// The filter that leaves out what is read beside it.
    fn filter(self) -> Option<String> {
        let bounds = [("start", self.from), ("end", self.to)];
        let bounds: Vec<String> = bounds
            .into_iter()
            .filter_map(|(bound, time)| Some(format!("{bound}={:.4}", time? - HALF_A_MILLISECOND)))
            .collect();
        (!bounds.is_empty()).then(|| format!("trim={}", bounds.join(":")))
    }
}

/// The pieces of the film at `path`, the first of them short for its download to
/// begin soon, or None for one that is better made whole: it is short, or its file
/// does not tell where it can be cut.
pub(in crate::offline) fn cut(path: &Path) -> Option<Vec<Piece>> {
    let film = Film::open(path, &[]).ok()?;
    let pieces = between(&cuts(film.beginnings()));
    (pieces.len() > 1).then_some(pieces)
}

fn cuts(beginnings: impl Iterator<Item = f64>) -> Vec<f64> {
    let mut beginnings = beginnings;
    let mut last = beginnings.next().unwrap_or_default();
    let mut cuts = Vec::new();
    for time in beginnings {
        let lasts = if cuts.is_empty() { FIRST_LASTS } else { EACH_LASTS };
        if time - last >= lasts {
            cuts.push(time);
            last = time;
        }
    }
    cuts
}

fn between(cuts: &[f64]) -> Vec<Piece> {
    let times = || cuts.iter().copied().map(Some);
    let starts = std::iter::once(None).chain(times());
    let ends = times().chain([None]);
    starts.zip(ends).map(|(from, to)| Piece { from, to }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_film_is_cut_where_it_can_be_begun_the_first_time_sooner() {
        let every_five_seconds = (0..20).map(|nth| f64::from(nth) * 5.0);

        let cuts = cuts(every_five_seconds);

        assert_eq!(cuts, [10.0, 40.0, 70.0]);
        assert_eq!(super::cuts([0.0, 5.0].into_iter()), [0.0; 0]);
    }

    #[test]
    fn the_pieces_of_a_film_follow_each_other_from_its_first_picture_to_its_last() {
        let pieces = between(&[10.0, 40.0]);

        let args: Vec<String> = pieces.iter().map(|piece| piece.input_args().join(" ")).collect();
        assert_eq!(
            args,
            [
                "-copyts -seek_timestamp 1 -to 11.000",
                "-copyts -seek_timestamp 1 -ss 10.000 -to 41.000",
                "-copyts -seek_timestamp 1 -ss 40.000",
            ]
        );
        let lasting: Vec<Option<f64>> = pieces.iter().map(|piece| piece.lasts()).collect();
        assert_eq!(lasting, [Some(10.0), Some(30.0), None]);
        let filters: Vec<String> = pieces.iter().filter_map(|piece| piece.filter()).collect();
        assert_eq!(filters, ["trim=end=9.9995", "trim=start=9.9995:end=39.9995", "trim=start=39.9995"]);
        assert_eq!(between(&[])[0].filter(), None);
    }
}
