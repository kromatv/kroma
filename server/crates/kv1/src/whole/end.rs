use crate::fragment::Writer;

const FREE: usize = 8;

/// Where a track goes on in one part of the file.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Entry {
    pub(super) time: u64,
    pub(super) place: u64,
    /// Which run of the part is its own, counted from 1.
    pub(super) run: u8,
}

/// The index a file ends with: for each track, when and where each of its runs
/// begins.
pub(super) fn end(tracks: &[Vec<Entry>]) -> Vec<u8> {
    let mut boxes = Writer::default();
    boxes.within(b"mfra", |boxes| {
        for (id, entries) in (1..).zip(tracks) {
            boxes.full((b"tfra", 1, 0), |boxes| {
                boxes.u32(id);
                boxes.u32(0);
                boxes.u32(entries.len() as u32);
                for entry in entries {
                    boxes.u64(entry.time);
                    boxes.u64(entry.place);
                    boxes.bytes(&[entry.run, 1, 1]);
                }
            });
        }
        boxes.full((b"mfro", 0, 0), |boxes| boxes.u32(len(tracks) as u32));
    });
    boxes.into_bytes()
}

/// The most an index of `tracks` tracks and `parts` parts comes to.
pub(super) fn longest(tracks: usize, parts: usize) -> usize {
    const AROUND: usize = 8 + 16;
    const TRACK: usize = 24;
    const ENTRY: usize = 19;
    AROUND + tracks * (TRACK + parts * ENTRY)
}

fn len(tracks: &[Vec<Entry>]) -> usize {
    tracks
        .iter()
        .map(|entries| longest(1, entries.len()) - longest(0, 0))
        .sum::<usize>()
        + longest(0, 0)
}

/// Nothing at all, `len` bytes of it, or `None` where there is no room to say so.
pub(super) fn filler(len: u64) -> Option<Vec<u8>> {
    let len = usize::try_from(len).ok()?;
    if len == 0 {
        return Some(Vec::new());
    }
    let nothing = len.checked_sub(FREE)?;
    let mut boxes = Writer::default();
    boxes.within(b"free", |boxes| boxes.zeros(nothing));
    Some(boxes.into_bytes())
}

#[cfg(test)]
mod tests;
