mod fragment;
mod movie;
mod run;
mod timeline;

use std::fs::File;

use anyhow::{anyhow, bail, Result};

use super::boxes::printable;
use super::top_level::{read_box, top_level};
use super::track::Track;
use fragment::Fragments;
use movie::read_moov;

const MAX_HEADER_BOX: u64 = 16 * 1024 * 1024;

pub(crate) fn read_track(file: &mut File) -> Result<Track> {
    let top = top_level(file)?;
    let moov = top
        .iter()
        .find(|b| &b.head.kind == b"moov")
        .ok_or_else(|| anyhow!("no moov box"))?;
    let (track, defaults) = read_moov(&read_box(file, moov, MAX_HEADER_BOX)?)?;
    let mut fragments = Fragments::new(track.id, defaults);
    for moof in top.iter().filter(|b| &b.head.kind == b"moof") {
        fragments.read(&read_box(file, moof, MAX_HEADER_BOX)?, moof.start)?;
    }
    let (start, samples) = fragments.into_samples();
    if samples.is_empty() {
        bail!(
            "the {} track holds no samples",
            printable(track.media.handler)
        );
    }
    Ok(Track {
        start,
        samples,
        ..track
    })
}

#[cfg(test)]
mod tests;
