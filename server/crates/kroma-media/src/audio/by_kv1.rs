use std::fs::File;
use std::io::{self, BufWriter, Write};
use std::path::Path;

use kv1::Speech;

use super::{Pcm, SampleFormat};
use crate::ffmpeg_run::Cancel;
use crate::listening::read_last;

/// Writes the sound number `track` of the film at `input` to `out`, on one channel.
pub(super) fn write(
    (input, track): (&Path, u32),
    (pcm, out): (Pcm, &Path),
    cancel: Cancel<'_>,
) -> Result<(), String> {
    read_last(input, track as usize, (cancel, |film| {
        let speech = film.speech(pcm.sample_rate).ok_or("its sound is only ever kept")?;
        write_all(speech, (pcm.format, out), cancel).map_err(|error| error.to_string())?;
        (!cancel()).then_some(()).ok_or_else(|| "cancelled".to_owned())
    }))
}

fn write_all(
    speech: Speech<'_>,
    (format, out): (SampleFormat, &Path),
    cancel: Cancel<'_>,
) -> io::Result<()> {
    let mut out = BufWriter::new(File::create(out)?);
    let mut written = Ok(());
    speech.tell(|sound| {
        written = sound.iter().try_for_each(|sample| write_one(*sample, format, &mut out));
        written.is_ok() && !cancel()
    })?;
    written.and_then(|()| out.flush())
}

fn write_one(sample: f32, format: SampleFormat, out: &mut impl Write) -> io::Result<()> {
    const LOUDEST: f32 = 32_768.0;
    match format {
        SampleFormat::F32le => out.write_all(&sample.to_le_bytes()),
        SampleFormat::S16le => {
            let sample = (sample * LOUDEST).round_ties_even() as i16;
            out.write_all(&sample.to_le_bytes())
        }
    }
}

#[cfg(test)]
mod tests;
