//! What a master playlist says of a stream before any of it is read: the codecs
//! it holds, as RFC 6381 writes them, and the size of its picture. Both are read
//! from the init ffmpeg wrote, so they say what the stream is rather than what
//! was asked for.

use std::fmt::{self, Display, Formatter};

use super::boxes::{Child, children, sample_entries, top};

const PICTURE_ENTRY: usize = 78;
const SOUND_ENTRY: usize = 28;
const FRAME_SIZE: usize = 24;
const FULL_BOX: usize = 4;

const NAMED_BY_THEIR_KIND: [(&[u8; 4], &str); 4] = [
    (b"ac-3", "ac-3"),
    (b"ec-3", "ec-3"),
    (b"Opus", "opus"),
    (b"fLaC", "flac"),
];

const STREAM: u8 = 3;
const DECODER: u8 = 4;
const DECODER_SPECIFIC: u8 = 5;
const LONGEST_SIZE: usize = 4;
const MPEG_4_AUDIO: u8 = 0x40;
const ESCAPED: u8 = 31;

/// A stream as the attributes of its `#EXT-X-STREAM-INF` tag.
#[derive(Clone, Debug, PartialEq)]
pub struct Variant {
    codecs: Vec<String>,
    frame: Option<(u16, u16)>,
}

impl Variant {
    /// Reads the init segment of a stream. `None` where one of its tracks holds
    /// a codec this has no name for.
    pub fn of(init: &[u8]) -> Option<Self> {
        let moov = top(init, b"moov")?;
        let entries = children(init, moov.inner())
            .filter(|child| &child.kind == b"trak")
            .map(|trak| sample_entries(init, &trak)?.next());
        let entries: Vec<Child> = entries.collect::<Option<_>>()?;
        let codecs = entries
            .iter()
            .map(|entry| codec(init, entry))
            .collect::<Option<Vec<_>>>()?;
        Some(Self {
            frame: entries.iter().find_map(|entry| frame(init, entry)),
            codecs,
        })
        .filter(|variant| !variant.codecs.is_empty())
    }
}

impl Display for Variant {
    fn fmt(&self, f: &mut Formatter<'_>) -> fmt::Result {
        write!(f, "CODECS=\"{}\"", self.codecs.join(","))?;
        match self.frame {
            Some((width, height)) => write!(f, ",RESOLUTION={width}x{height}"),
            None => Ok(()),
        }
    }
}

fn codec(init: &[u8], entry: &Child) -> Option<String> {
    if is_picture(entry) {
        picture(init, entry)
    } else {
        sound(init, entry)
    }
}

fn picture(init: &[u8], entry: &Child) -> Option<String> {
    match &entry.kind {
        b"avc1" | b"avc3" => h264(entry, record(init, entry, b"avcC")?),
        b"hvc1" | b"hev1" => h265(entry, record(init, entry, b"hvcC")?),
        _ => vp9(record(init, entry, b"vpcC")?),
    }
}

fn sound(init: &[u8], entry: &Child) -> Option<String> {
    if &entry.kind == b"mp4a" {
        return mpeg_audio(record(init, entry, b"esds")?);
    }
    NAMED_BY_THEIR_KIND
        .iter()
        .find(|(kind, _)| **kind == entry.kind)
        .map(|(_, name)| (*name).to_string())
}

fn is_picture(entry: &Child) -> bool {
    matches!(&entry.kind, b"avc1" | b"avc3" | b"hvc1" | b"hev1" | b"vp09")
}

fn frame(init: &[u8], entry: &Child) -> Option<(u16, u16)> {
    if !is_picture(entry) {
        return None;
    }
    let size = init.get(entry.body + FRAME_SIZE..)?.first_chunk::<4>()?;
    let [w1, w2, h1, h2] = *size;
    Some((u16::from_be_bytes([w1, w2]), u16::from_be_bytes([h1, h2])))
}

fn record<'a>(init: &'a [u8], entry: &Child, kind: &[u8; 4]) -> Option<&'a [u8]> {
    let header = if is_picture(entry) {
        PICTURE_ENTRY
    } else {
        SOUND_ENTRY
    };
    let record =
        children(init, entry.body + header..entry.inner().end).find(|child| &child.kind == kind)?;
    init.get(record.inner())
}

fn name_of(entry: &Child) -> String {
    String::from_utf8_lossy(&entry.kind).into_owned()
}

fn h264(entry: &Child, avcc: &[u8]) -> Option<String> {
    let [_, profile, constraints, level] = *avcc.first_chunk()?;
    let name = name_of(entry);
    Some(format!("{name}.{profile:02X}{constraints:02X}{level:02X}"))
}

fn h265(entry: &Child, hvcc: &[u8]) -> Option<String> {
    let general = *hvcc.get(1)?;
    let space = ["", "A", "B", "C"][usize::from(general >> 6)];
    let tier = if general & 0x20 == 0 { 'L' } else { 'H' };
    let compatible = u32::from_be_bytes(*hvcc.get(2..)?.first_chunk()?).reverse_bits();
    let constraints = hvcc.get(6..12)?;
    let set = constraints.iter().rposition(|byte| *byte != 0);
    let constraints: String = constraints[..set.map_or(0, |last| last + 1)]
        .iter()
        .map(|byte| format!(".{byte:X}"))
        .collect();
    Some(format!(
        "{}.{space}{}.{compatible:X}.{tier}{}{constraints}",
        name_of(entry),
        general & 0x1f,
        hvcc.get(12)?,
    ))
}

fn vp9(vpcc: &[u8]) -> Option<String> {
    let [profile, level, depth] = *vpcc.get(FULL_BOX..)?.first_chunk()?;
    Some(format!("vp09.{profile:02}.{level:02}.{:02}", depth >> 4))
}

fn mpeg_audio(esds: &[u8]) -> Option<String> {
    let decoder = decoder(esds)?;
    let kind = *decoder.first()?;
    if kind != MPEG_4_AUDIO {
        return Some(format!("mp4a.{kind:02X}"));
    }
    let specific = descriptor(decoder.get(13..)?, DECODER_SPECIFIC)?;
    Some(format!(
        "mp4a.40.{}",
        object_type(*specific.first_chunk()?)
    ))
}

fn decoder(esds: &[u8]) -> Option<&[u8]> {
    let stream = descriptor(esds.get(FULL_BOX..)?, STREAM)?;
    descriptor(stream.get(3..)?, DECODER)
}

fn object_type([first, second]: [u8; 2]) -> u8 {
    match first >> 3 {
        ESCAPED => 32 + ((first & 7) << 3 | second >> 5),
        object => object,
    }
}

fn descriptor(bytes: &[u8], tag: u8) -> Option<&[u8]> {
    let (_, sized) = bytes.split_first().filter(|(found, _)| **found == tag)?;
    let digits = sized
        .iter()
        .take(LONGEST_SIZE)
        .position(|byte| byte & 0x80 == 0)?
        + 1;
    let size = sized[..digits]
        .iter()
        .fold(0, |size, byte| (size << 7) | usize::from(byte & 0x7f));
    sized.get(digits..digits + size)
}

#[cfg(test)]
mod tests;
