use std::path::Path;

use kroma_media::ffmpeg_run::Cancel;
use kroma_media::listening::listen;
use rusty_chromaprint::{Configuration, Fingerprinter};

use super::{Window, WindowFp, config, window_start_s};

const SPEAKERS: u32 = 2;

/// The fingerprint of `window` of `path`, by what KV1 plays of its sound number
/// `track`. An end window goes to the real end of the file, longer or shorter than
/// its probed duration.
pub(super) fn heard(
    path: &Path,
    window: Window,
    (track, stop): (usize, Cancel<'_>),
) -> Result<WindowFp, String> {
    let from = window_start_s(window.secs, window.from_end, window.duration_s);
    let most = if window.from_end { u32::MAX } else { window.secs };
    listen(path, (track, from), (stop, |sound| {
        let mut ear = Ear::new(&config(), sound.rate(), most)?;
        let told = sound.tell(|more| ear.hear(more) && !stop());
        told.map_err(|error| error.to_string())?;
        ear.fingerprint(from).ok_or_else(|| "it has no sound there".to_owned())
    }))
}

/// The items of the sound number `track` of `path` from end to end, as `config` makes
/// them.
pub(super) fn whole(
    path: &Path,
    config: &Configuration,
    (track, stop): (usize, Cancel<'_>),
) -> Result<Vec<u32>, String> {
    listen(path, (track, 0.0), (stop, |sound| {
        let mut ear = Ear::new(config, sound.rate(), u32::MAX)?;
        let told = sound.tell(|more| ear.hear(more) && !stop());
        told.map_err(|error| error.to_string())?;
        let heard = ear.fingerprint(0.0).ok_or("it has no sound")?;
        Ok(heard.data)
    }))
}

struct Ear {
    print: Fingerprinter,
    a_second: usize,
    heard: usize,
    most: usize,
}

impl Ear {
    fn new(config: &Configuration, rate: u32, seconds: u32) -> Result<Self, String> {
        let mut print = Fingerprinter::new(config);
        let begun = print.start(rate, SPEAKERS);
        begun.map_err(|error| format!("{error:?}"))?;
        let a_second = (rate * SPEAKERS) as usize;
        Ok(Self {
            print,
            a_second,
            heard: 0,
            most: a_second.saturating_mul(seconds as usize),
        })
    }

    // Whether it is to hear more after that.
    fn hear(&mut self, sound: &[i16]) -> bool {
        let sound = &sound[..sound.len().min(self.most - self.heard)];
        self.print.consume(sound);
        self.heard += sound.len();
        self.heard < self.most
    }

    fn fingerprint(mut self, from: f64) -> Option<WindowFp> {
        self.print.finish();
        (self.heard != 0).then(|| WindowFp {
            data: self.print.fingerprint().to_vec(),
            window_start_s: from,
            len_s: self.heard as f64 / self.a_second as f64,
        })
    }
}

#[cfg(test)]
mod tests;
