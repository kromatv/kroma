use anyhow::{anyhow, Result};

use crate::mp4::boxes::Child;
use crate::mp4::reader::Reader;
use crate::mp4::track::Sample;

const DATA_OFFSET: u32 = 0x01;
const FIRST_SAMPLE_FLAGS: u32 = 0x04;
const SAMPLE_DURATION: u32 = 0x100;
const SAMPLE_SIZE: u32 = 0x200;
const SAMPLE_FLAGS: u32 = 0x400;
const SAMPLE_COMPOSITION_OFFSET: u32 = 0x800;
const NON_SYNC: u32 = 0x0001_0000;

#[derive(Clone, Copy, Default)]
pub(super) struct Defaults {
    pub(super) duration: u32,
    pub(super) size: u32,
    pub(super) flags: u32,
}

pub(super) struct Run<'a> {
    pub(super) count: usize,
    data_offset: Option<i32>,
    first_flags: Option<u32>,
    version: u8,
    flags: u32,
    defaults: Defaults,
    fields: Reader<'a>,
}

impl<'a> Run<'a> {
    pub(super) fn open(trun: &Child<'a>, defaults: Defaults) -> Result<Self> {
        let (version, flags, mut fields) = trun.full()?;
        Ok(Self {
            count: fields.u32()? as usize,
            data_offset: fields.u32_if(flags, DATA_OFFSET)?.map(u32::cast_signed),
            first_flags: fields.u32_if(flags, FIRST_SAMPLE_FLAGS)?,
            version,
            flags,
            defaults,
            fields,
        })
    }

    pub(super) fn start(&self, base: u64, previous_end: u64) -> Result<u64> {
        let Some(offset) = self.data_offset else {
            return Ok(previous_end);
        };
        u64::try_from(i64::try_from(base)? + i64::from(offset))
            .map_err(|_| anyhow!("a sample before the file"))
    }

    pub(super) fn next_sample(&mut self, offset: u64) -> Result<Sample> {
        let duration = self.fields.u32_if(self.flags, SAMPLE_DURATION)?;
        let size = self.fields.u32_if(self.flags, SAMPLE_SIZE)?;
        let flags = self
            .fields
            .u32_if(self.flags, SAMPLE_FLAGS)?
            .or(self.first_flags.take())
            .unwrap_or(self.defaults.flags);
        let cto = self.fields.u32_if(self.flags, SAMPLE_COMPOSITION_OFFSET)?;
        Ok(Sample {
            offset,
            size: size.unwrap_or(self.defaults.size),
            duration: duration.unwrap_or(self.defaults.duration),
            cto: cto.map_or(0, |raw| composition_offset(self.version, raw)),
            sync: flags & NON_SYNC == 0,
        })
    }
}

fn composition_offset(version: u8, raw: u32) -> i32 {
    match version {
        0 => i32::try_from(raw).unwrap_or(i32::MAX),
        _ => raw.cast_signed(),
    }
}
