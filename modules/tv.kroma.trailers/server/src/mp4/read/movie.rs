use anyhow::{anyhow, bail, Result};

use super::run::Defaults;
use crate::mp4::boxes::{children, every, find, need, Child, Kind};
use crate::mp4::reader::Reader;
use crate::mp4::track::{Edit, Media, Track};

const MAX_EDITS: u32 = 64;

pub(super) fn read_moov(moov: &[u8]) -> Result<(Track, Defaults)> {
    let movie_timescale = read_mvhd(&need(moov, b"mvhd")?)?;
    let track = read_trak(need(moov, b"trak")?.body, movie_timescale)?;
    let defaults = read_mvex(moov, track.id)?;
    if track.media.timescale == 0 || movie_timescale == 0 {
        bail!("a timescale of zero");
    }
    Ok((track, defaults))
}

fn read_trak(trak: &[u8], movie_timescale: u32) -> Result<Track> {
    let (id, width, height) = read_tkhd(&need(trak, b"tkhd")?)?;
    Ok(Track {
        id,
        width,
        height,
        movie_timescale,
        edits: read_edts(trak)?,
        media: read_mdia(need(trak, b"mdia")?.body)?,
        start: 0,
        samples: Vec::new(),
    })
}

fn read_mdia(mdia: &[u8]) -> Result<Media> {
    let (timescale, language) = read_mdhd(&need(mdia, b"mdhd")?)?;
    let hdlr = need(mdia, b"hdlr")?;
    let handler = read_handler(&hdlr)?;
    let minf = need(mdia, b"minf")?.body;
    Ok(Media {
        timescale,
        language,
        handler,
        hdlr: hdlr.whole.to_vec(),
        media_header: media_header(minf)?.whole.to_vec(),
        dinf: need(minf, b"dinf")?.whole.to_vec(),
        stsd: sample_description(minf)?.whole.to_vec(),
    })
}

fn media_header(minf: &[u8]) -> Result<Child<'_>> {
    children(minf)?
        .into_iter()
        .find(|c| matches!(&c.kind, b"vmhd" | b"smhd" | b"nmhd" | b"sthd"))
        .ok_or_else(|| anyhow!("no media header box"))
}

fn sample_description(minf: &[u8]) -> Result<Child<'_>> {
    need(need(minf, b"stbl")?.body, b"stsd")
}

fn read_mvhd(mvhd: &Child<'_>) -> Result<u32> {
    let (version, _, mut reader) = mvhd.full()?;
    reader.skip_times(version, 2)?;
    reader.u32()
}

fn read_tkhd(tkhd: &Child<'_>) -> Result<(u32, u32, u32)> {
    let (version, _, mut reader) = tkhd.full()?;
    reader.skip_times(version, 2)?;
    let id = reader.u32()?;
    reader.skip(4)?;
    reader.skip_times(version, 1)?;
    reader.skip(8 + 2 + 2 + 2 + 2 + 36)?;
    Ok((id, reader.u32()?, reader.u32()?))
}

fn read_mdhd(mdhd: &Child<'_>) -> Result<(u32, u16)> {
    let (version, _, mut reader) = mdhd.full()?;
    reader.skip_times(version, 2)?;
    let timescale = reader.u32()?;
    reader.skip_times(version, 1)?;
    Ok((timescale, reader.u16()?))
}

fn read_handler(hdlr: &Child<'_>) -> Result<Kind> {
    let (_, _, mut reader) = hdlr.full()?;
    reader.skip(4)?;
    reader.kind()
}

fn read_edts(trak: &[u8]) -> Result<Vec<Edit>> {
    let Some(edts) = find(trak, b"edts")? else {
        return Ok(Vec::new());
    };
    match find(edts.body, b"elst")? {
        Some(elst) => read_elst(&elst),
        None => Ok(Vec::new()),
    }
}

fn read_elst(elst: &Child<'_>) -> Result<Vec<Edit>> {
    let (version, _, mut reader) = elst.full()?;
    let count = reader.u32()?;
    (0..count.min(MAX_EDITS))
        .map(|_| {
            Ok(Edit {
                segment_duration: reader.time(version)?,
                media_time: reader.signed_time(version)?,
                rate: reader.u32()?,
            })
        })
        .collect()
}

fn read_mvex(moov: &[u8], track_id: u32) -> Result<Defaults> {
    match find(moov, b"mvex")? {
        Some(mvex) => trex_for(mvex.body, track_id),
        None => Ok(Defaults::default()),
    }
}

fn trex_for(mvex: &[u8], track_id: u32) -> Result<Defaults> {
    for trex in every(mvex, b"trex")? {
        let (_, _, mut reader) = trex.full()?;
        if reader.u32()? == track_id {
            return read_defaults(&mut reader);
        }
    }
    Ok(Defaults::default())
}

fn read_defaults(reader: &mut Reader<'_>) -> Result<Defaults> {
    reader.skip(4)?;
    Ok(Defaults {
        duration: reader.u32()?,
        size: reader.u32()?,
        flags: reader.u32()?,
    })
}

#[cfg(test)]
mod tests;
