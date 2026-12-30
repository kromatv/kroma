use crate::form::Form;
use crate::reader::Reader;
use crate::room::CINEMA;
use crate::stream::Stream;
use peak::Peak;
use weighting::Weighting;

mod peak;
mod weighting;

/// The sound of each speaker of a home cinema at one moment, as loud as 16 bits can
/// be.
type Moment = [f32; CINEMA];

const LOUDEST: f64 = 32_768.0;
const TENTHS: u32 = 10;
/// How many tenths of a second loudness is told of at once, and how many its range.
const AT_ONCE: usize = 4;
const IN_A_WHILE: usize = 30;
/// Under this many LUFS nothing counts as sound.
const SILENT: f64 = -70.0;
/// How far under the rest a quiet part may be and still count.
const QUIETER: f64 = -10.0;
const MUCH_QUIETER: f64 = -20.0;

/// How loud a track of sound is, as EBU R 128 tells it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Loudness {
    /// All of it, in LUFS. A silent track is at -70.
    pub all: f64,
    /// Its middle channel alone, in LUFS, where people speak in a film that has one.
    pub middle: f64,
    /// How far its quiet parts are from its loud ones, in LU.
    pub range: f64,
    /// The loudest it comes to, between two samples too, in decibels under full
    /// scale. It is minus infinity for a silent track.
    pub peak: f64,
}

/// Tells how loud a track of sound is, out of all of its samples in order.
pub struct Meter {
    reader: Box<dyn Reader>,
    heard: Vec<f32>,
    weighting: Weighting,
    peak: Peak,
    /// How many moments a tenth of a second has.
    tenth: usize,
    /// How much sound there was in each tenth of a second, and in its middle alone.
    all: Vec<f64>,
    middle: Vec<f64>,
}

impl Meter {
    /// For the track `stream` was read from.
    pub fn new(stream: &Stream) -> Self {
        Self::of(stream.reader(Form::Cinema), stream.rate())
    }

    fn of(reader: Box<dyn Reader>, rate: u32) -> Self {
        Self {
            reader,
            heard: Vec::new(),
            weighting: Weighting::new(rate),
            peak: Peak::new(),
            tenth: (rate / TENTHS).max(1) as usize,
            all: Vec::new(),
            middle: Vec::new(),
        }
    }

    /// Hears `blocks`, the next samples of the track. A damaged one is silent.
    pub fn hear<'a>(&mut self, blocks: impl Iterator<Item = &'a [u8]>) {
        for block in blocks {
            let before = self.heard.len();
            self.reader.read(block, &mut self.heard);
            self.peak.hear(&self.heard[before..]);
            self.measure();
        }
    }

    /// How loud what was heard so far is.
    pub fn loudness(&self) -> Loudness {
        let all = over(&self.all, AT_ONCE);
        Loudness {
            all: level(counted(&all, QUIETER).1),
            middle: level(counted(&over(&self.middle, AT_ONCE), QUIETER).1),
            range: range(&over(&self.all, IN_A_WHILE)),
            peak: 20.0 * (f64::from(self.peak.loudest()) / LOUDEST).log10(),
        }
    }

    fn measure(&mut self) {
        let (moments, _) = self.heard.as_chunks::<CINEMA>();
        let tenths = moments.chunks_exact(self.tenth);
        let measured = tenths.len() * self.tenth * CINEMA;
        for tenth in tenths {
            let powers = self.weighting.powers(tenth);
            self.all.push(powers.all);
            self.middle.push(powers.middle);
        }
        self.heard.drain(..measured);
    }
}

// How much sound there is in each `lasting` tenths of a second that follow each
// other.
fn over(tenths: &[f64], lasting: usize) -> Vec<f64> {
    let mean = |some: &[f64]| some.iter().sum::<f64>() / lasting as f64;
    tenths.windows(lasting).map(mean).collect()
}

// The least that counts where what is `under` the rest does not, and how much
// sound there is in what does.
fn counted(powers: &[f64], under: f64) -> (f64, f64) {
    let least = power(SILENT);
    let relative = mean_from(powers, least) * 10f64.powf(under / 10.0);
    let least = least.max(relative);
    (least, mean_from(powers, least))
}

fn mean_from(powers: &[f64], least: f64) -> f64 {
    let counted = powers.iter().filter(|power| **power >= least);
    let (sum, count) = counted.fold((0.0, 0.0), |(sum, count), power| (sum + power, count + 1.0));
    sum / f64::max(count, 1.0)
}

fn range(powers: &[f64]) -> f64 {
    let (least, _) = counted(powers, MUCH_QUIETER);
    let mut counted: Vec<f64> = powers
        .iter()
        .copied()
        .filter(|power| *power >= least)
        .collect();
    counted.sort_unstable_by(f64::total_cmp);
    let last = counted.len().saturating_sub(1) as f64;
    let at = |share: f64| counted.get((last * share).round() as usize);
    match (at(0.1), at(0.95)) {
        (Some(quiet), Some(loud)) => level(*loud) - level(*quiet),
        _ => 0.0,
    }
}

// A tone of 997 Hz as loud as it can be in one channel comes to -3.01 LUFS.
const OFFSET: f64 = -0.691;

fn level(power: f64) -> f64 {
    (OFFSET + 10.0 * power.log10()).max(SILENT)
}

fn power(level: f64) -> f64 {
    10f64.powf((level - OFFSET) / 10.0)
}

#[cfg(test)]
mod tests;
