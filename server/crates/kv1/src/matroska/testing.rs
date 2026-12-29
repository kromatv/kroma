//! Elements of a Matroska file, written one inside another.

/// The element `id`, whose content is `inside`.
pub(crate) fn element(id: u64, inside: &[&[u8]]) -> Vec<u8> {
    const EIGHT_BYTES: u64 = 1 << 56;
    let content = inside.concat();
    let id: Vec<u8> = id
        .to_be_bytes()
        .into_iter()
        .skip_while(|byte| *byte == 0)
        .collect();
    let len = (EIGHT_BYTES | content.len() as u64).to_be_bytes();
    [&id, &len[..], &content].concat()
}

pub(crate) fn value(id: u64, value: u64) -> Vec<u8> {
    element(id, &[&value.to_be_bytes()])
}

/// What a block holds before its frames, for one of `track` at `after` the time
/// of its cluster.
pub(crate) fn opened(track: u8, after: i16, flags: u8) -> Vec<u8> {
    let [high, low] = after.to_be_bytes();
    vec![0x80 | track, high, low, flags]
}

/// A block that stands for itself, whose picture nothing before it is needed for
/// where `is_key`.
pub(crate) fn block((track, after): (u8, i16), is_key: bool, frame: &[u8]) -> Vec<u8> {
    let flags = if is_key { 0x80 } else { 0 };
    element(0xA3, &[&opened(track, after, flags), frame])
}

pub(crate) fn cluster(time: u64, blocks: &[Vec<u8>]) -> Vec<u8> {
    element(0x1F43_B675, &[&value(0xE7, time), &blocks.concat()])
}
