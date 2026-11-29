use std::ops::Range;

use super::boxes::{Child, children, first, read_u32};

const BASE_DATA_OFFSET: u32 = 0x00_0001;
const BASE_IS_MOOF: u32 = 0x02_0000;
const DATA_OFFSET: u32 = 0x00_0001;
const FLAGS: u32 = 0x00ff_ffff;

pub(super) struct Track {
    pub(super) traf: Child,
    pub(super) trun: Child,
    pub(super) data: usize,
}

impl Track {
    pub(super) fn id(&self, segment: &[u8]) -> Option<u32> {
        read_u32(segment, first(segment, &self.traf, b"tfhd")?.body + 4)
    }
}

pub(super) fn only(segment: &[u8], within: Range<usize>, kind: &[u8; 4]) -> Option<Child> {
    let mut found = children(segment, within).filter(|child| &child.kind == kind);
    let child = found.next()?;
    found.next().is_none().then_some(child)
}

pub(super) fn tracks(segment: &[u8], moof: &Child) -> Option<Vec<Track>> {
    children(segment, moof.inner())
        .filter(|child| &child.kind == b"traf")
        .map(|traf| track(segment, moof, traf))
        .collect()
}

pub(super) fn flags(segment: &[u8], full_box: &Child) -> Option<u32> {
    read_u32(segment, full_box.body).map(|word| word & FLAGS)
}

fn track(segment: &[u8], moof: &Child, traf: Child) -> Option<Track> {
    moof_based(segment, &traf)?;
    let trun = only(segment, traf.inner(), b"trun")?;
    (flags(segment, &trun)? & DATA_OFFSET != 0).then_some(())?;
    let offset = usize::try_from(read_u32(segment, trun.body + 8)?).ok()?;
    Some(Track {
        traf,
        trun,
        data: moof.start.checked_add(offset)?,
    })
}

fn moof_based(segment: &[u8], traf: &Child) -> Option<()> {
    let tfhd = flags(segment, &first(segment, traf, b"tfhd")?)?;
    (tfhd & BASE_IS_MOOF != 0 && tfhd & BASE_DATA_OFFSET == 0).then_some(())
}
