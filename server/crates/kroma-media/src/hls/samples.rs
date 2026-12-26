use super::boxes::{Child, first, read_u32};
use super::fragment::{
    COMPOSITION, DATA_OFFSET, DURATION, FIRST_SAMPLE_FLAGS, SAMPLE_FLAGS, SIZE, Track, composition,
    flags,
};

const DESCRIPTION: u32 = 0x00_0002;
const USUAL_DURATION: u32 = 0x00_0008;
const USUAL_SIZE: u32 = 0x00_0010;
const USUAL_FLAGS: u32 = 0x00_0020;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Sample {
    pub(super) duration: u32,
    pub(super) size: u32,
    pub(super) flags: u32,
    pub(super) offset: u32,
}

impl Sample {
    pub(super) fn fields(&self) -> [u32; 4] {
        [self.duration, self.size, self.flags, self.offset]
    }

    pub(super) fn lasts_longer(&mut self, by: u64) {
        let by = u32::try_from(by).unwrap_or(u32::MAX);
        self.duration = self.duration.saturating_add(by);
    }

    pub(super) fn presented(&self, decoded: i64, version: u8) -> i64 {
        decoded + composition(self.offset, version)
    }
}

struct Fields<'a> {
    bytes: &'a [u8],
    at: usize,
    present: u32,
}

impl Fields<'_> {
    fn next(&mut self, field: u32) -> Option<Option<u32>> {
        if self.present & field == 0 {
            return Some(None);
        }
        let value = read_u32(self.bytes, self.at)?;
        self.at += 4;
        Some(Some(value))
    }

    fn sample(&mut self, usual: Usual, special: Option<u32>) -> Option<Sample> {
        Some(Sample {
            duration: self.next(DURATION)?.or(usual.duration)?,
            size: self.next(SIZE)?.or(usual.size)?,
            flags: special.or(self.next(SAMPLE_FLAGS)?).or(usual.flags)?,
            offset: self.next(COMPOSITION)?.unwrap_or(0),
        })
    }
}

#[derive(Clone, Copy)]
struct Usual {
    duration: Option<u32>,
    size: Option<u32>,
    flags: Option<u32>,
}

impl Usual {
    fn read(segment: &[u8], tfhd: &Child) -> Option<Self> {
        let mut fields = Fields {
            bytes: segment,
            at: tfhd.body + 8,
            present: flags(segment, tfhd)?,
        };
        fields.next(DESCRIPTION)?;
        Some(Self {
            duration: fields.next(USUAL_DURATION)?,
            size: fields.next(USUAL_SIZE)?,
            flags: fields.next(USUAL_FLAGS)?,
        })
    }
}

/// The samples of `track`, each with what its fragment says of all of them.
pub(super) fn samples_of(segment: &[u8], track: &Track) -> Option<Vec<Sample>> {
    let usual = Usual::read(segment, &first(segment, &track.traf, b"tfhd")?)?;
    let count = read_u32(segment, track.trun.body + 4)?;
    let mut fields = Fields {
        bytes: segment,
        at: track.trun.body + 8,
        present: flags(segment, &track.trun)?,
    };
    fields.next(DATA_OFFSET)?;
    let opening = fields.next(FIRST_SAMPLE_FLAGS)?;
    (0..count)
        .map(|index| fields.sample(usual, opening.filter(|_| index == 0)))
        .collect()
}

#[cfg(test)]
mod tests;
