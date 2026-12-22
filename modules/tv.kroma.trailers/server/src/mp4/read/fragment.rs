use anyhow::Result;

use super::run::{Defaults, Run};
use super::timeline::Timeline;
use crate::mp4::boxes::{every, find, need, Child};
use crate::mp4::reader::Reader;
use crate::mp4::track::Sample;

const BASE_DATA_OFFSET: u32 = 0x01;
const SAMPLE_DESCRIPTION: u32 = 0x02;
const DEFAULT_DURATION: u32 = 0x08;
const DEFAULT_SIZE: u32 = 0x10;
const DEFAULT_FLAGS: u32 = 0x20;
const BASE_IS_MOOF: u32 = 0x0002_0000;

pub(super) struct Fragments {
    track_id: u32,
    trex: Defaults,
    timeline: Timeline,
}

struct TrackFragment {
    base_offset: Option<u64>,
    base_is_moof: bool,
    defaults: Defaults,
}

impl Fragments {
    pub(super) fn new(track_id: u32, trex: Defaults) -> Self {
        Self {
            track_id,
            trex,
            timeline: Timeline::default(),
        }
    }

    pub(super) fn into_samples(self) -> (u64, Vec<Sample>) {
        (self.timeline.start, self.timeline.samples)
    }

    pub(super) fn read(&mut self, moof: &[u8], moof_start: u64) -> Result<()> {
        let mut previous_end: Option<u64> = None;
        for traf in every(moof, b"traf")? {
            let tfhd = need(traf.body, b"tfhd")?;
            if let Some(fragment) = read_tfhd(&tfhd, self.track_id, self.trex)? {
                let base = fragment.base(moof_start, previous_end);
                previous_end = Some(self.read_runs(traf.body, base, fragment.defaults)?);
            }
        }
        Ok(())
    }

    fn read_runs(&mut self, traf: &[u8], base: u64, defaults: Defaults) -> Result<u64> {
        self.align(traf)?;
        let mut end = base;
        for trun in every(traf, b"trun")? {
            let run = Run::open(&trun, defaults)?;
            let start = run.start(base, end)?;
            end = self.timeline.append(run, start)?;
        }
        Ok(end)
    }

    fn align(&mut self, traf: &[u8]) -> Result<()> {
        if let Some(tfdt) = find(traf, b"tfdt")? {
            let (version, _, mut reader) = tfdt.full()?;
            self.timeline.align(reader.time(version)?);
        }
        Ok(())
    }
}

impl TrackFragment {
    fn base(&self, moof_start: u64, previous_end: Option<u64>) -> u64 {
        self.base_offset
            .or(previous_end.filter(|_| !self.base_is_moof))
            .unwrap_or(moof_start)
    }
}

fn read_tfhd(tfhd: &Child<'_>, track_id: u32, trex: Defaults) -> Result<Option<TrackFragment>> {
    let (_, flags, mut reader) = tfhd.full()?;
    if reader.u32()? != track_id {
        return Ok(None);
    }
    let base_offset = match flags & BASE_DATA_OFFSET {
        0 => None,
        _ => Some(reader.u64()?),
    };
    reader.u32_if(flags, SAMPLE_DESCRIPTION)?;
    Ok(Some(TrackFragment {
        base_offset,
        base_is_moof: flags & BASE_IS_MOOF != 0,
        defaults: read_defaults(&mut reader, flags, trex)?,
    }))
}

fn read_defaults(reader: &mut Reader<'_>, flags: u32, trex: Defaults) -> Result<Defaults> {
    Ok(Defaults {
        duration: reader
            .u32_if(flags, DEFAULT_DURATION)?
            .unwrap_or(trex.duration),
        size: reader.u32_if(flags, DEFAULT_SIZE)?.unwrap_or(trex.size),
        flags: reader.u32_if(flags, DEFAULT_FLAGS)?.unwrap_or(trex.flags),
    })
}
