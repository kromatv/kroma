mod body;
mod boxes;
#[cfg(test)]
pub(crate) mod fixture;
mod layout;
mod read;
mod reader;
mod top_level;
mod track;
mod write;

use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::Path;

use anyhow::{bail, Context, Result};

use track::{longest, Track};

pub(crate) struct Remuxed {
    pub(crate) bytes: u64,
    pub(crate) duration_ms: u64,
    pub(crate) width: u32,
    pub(crate) height: u32,
}

pub(crate) fn remux(video: &Path, audio: &Path, out: &Path) -> Result<Remuxed> {
    let (video, picture) = open_stream(video, "video")?;
    let (audio, sound) = open_stream(audio, "audio")?;
    if &picture.media.handler != b"vide" || &sound.media.handler != b"soun" {
        bail!("expected one video and one audio stream");
    }
    let (width, height) = (picture.width >> 16, picture.height >> 16);
    let tracks = [picture, sound];
    let mut file = BufWriter::new(File::create(out).context("create the trailer file")?);
    let bytes = write::write(&mut file, &mut [video, audio], &tracks)?;
    file.flush()?;
    Ok(Remuxed {
        bytes,
        duration_ms: longest(&tracks),
        width,
        height,
    })
}

fn open_stream(path: &Path, name: &str) -> Result<(File, Track)> {
    let mut file = File::open(path).with_context(|| format!("open the {name} stream"))?;
    let track = read::read_track(&mut file).with_context(|| format!("read the {name} stream"))?;
    Ok((file, track))
}

#[cfg(test)]
mod tests;
