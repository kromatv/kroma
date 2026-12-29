use super::Writer;
use crate::track::{Codec, Track};

const DOTS_PER_INCH: u32 = 72 << 16;
const COLOUR_DEPTH: u16 = 24;
const HEVC_ARRAYS: usize = 22;

/// The names of the boxes that say what a picture is coded as, or `None` for a
/// codec MP4 has none for here.
pub(crate) fn named(picture: &Track) -> Option<(&'static [u8; 4], &'static [u8; 4])> {
    let holds_its_sets = picture
        .config
        .get(HEVC_ARRAYS)
        .is_some_and(|count| *count > 0);
    match picture.codec {
        Codec::H264 => Some((b"avc1", b"avcC")),
        Codec::H265 if holds_its_sets => Some((b"hvc1", b"hvcC")),
        Codec::H265 => Some((b"hev1", b"hvcC")),
        Codec::Av1 => Some((b"av01", b"av1C")),
        Codec::Vp9 => Some((b"vp09", b"vpcC")),
        _ => None,
    }
    .filter(|_| !picture.config.is_empty())
}

pub(super) fn picture_entry(boxes: &mut Writer, picture: &Track) {
    let Some((entry, record)) = named(picture) else {
        return;
    };
    boxes.within(entry, |boxes| {
        boxes.zeros(6);
        boxes.u16(1);
        boxes.zeros(16);
        boxes.u16(picture.size.0);
        boxes.u16(picture.size.1);
        boxes.u32(DOTS_PER_INCH);
        boxes.u32(DOTS_PER_INCH);
        boxes.u32(0);
        boxes.u16(1);
        boxes.zeros(32);
        boxes.u16(COLOUR_DEPTH);
        boxes.u16(u16::MAX);
        boxes.within(record, |boxes| boxes.bytes(&picture.config));
        boxes.bytes(&picture.described);
    });
}
