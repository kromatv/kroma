mod edits;
mod movie;
mod payload;
mod tables;

use std::fs::File;
use std::io::Write;

use anyhow::{ensure, Result};

use super::body::boxed;
use super::layout::plan;
use super::track::Track;
use movie::moov;
use payload::Payload;

pub(crate) fn write(out: &mut impl Write, inputs: &mut [File], tracks: &[Track]) -> Result<u64> {
    let payload = Payload::of(plan(tracks));
    let ftyp = ftyp();
    let payload_header = payload.header();
    let probe = moov(tracks, &payload, 0);
    let start = (ftyp.len() + probe.len() + payload_header.len()) as u64;
    let moov = moov(tracks, &payload, start);
    let same = moov.len() == probe.len();
    ensure!(same, "the movie header changed size between its two passes");
    out.write_all(&[ftyp, moov, payload_header].concat())?;
    payload.copy(inputs, out)?;
    Ok(start + payload.bytes)
}

fn ftyp() -> Vec<u8> {
    boxed(
        b"ftyp",
        &[
            b"isom",
            &0x200u32.to_be_bytes(),
            b"isom",
            b"iso2",
            b"avc1",
            b"mp41",
        ],
    )
}
