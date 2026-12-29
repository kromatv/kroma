use kv1_sound::Stream;

use super::Writer;
use crate::track::{Codec, Track};

/// The sound a player is given: the film's own, or stereo AAC made out of it.
pub(crate) enum Heard<'a> {
    Kept {
        track: &'a Track,
        stream: Option<&'a Stream>,
    },
    Made {
        track: &'a Track,
        config: [u8; 2],
    },
}

impl Heard<'_> {
    pub(crate) fn rate(&self) -> u32 {
        match self {
            Self::Kept { track, .. } | Self::Made { track, .. } => track.rate,
        }
    }

    pub(super) fn language(&self) -> [u8; 3] {
        match self {
            Self::Kept { track, .. } | Self::Made { track, .. } => track.language,
        }
    }
}

pub(super) fn sound_entry(boxes: &mut Writer, sound: &Heard<'_>) {
    match sound {
        Heard::Made { track, config } => aac(boxes, (track.rate, 2), config),
        Heard::Kept {
            track,
            stream: Some(stream),
        } => read(boxes, track, stream),
        Heard::Kept {
            track,
            stream: None,
        } => {
            aac(boxes, (track.rate, track.channels), &track.config);
        }
    }
}

// Sound that says of itself what a player has to know, in a box of its own.
fn read(boxes: &mut Writer, track: &Track, stream: &Stream) {
    let (entry_of, record_of, record) = match stream {
        Stream::Dolby(stream) if track.codec == Codec::Ac3 => {
            (b"ac-3", b"dac3", stream.dac3().to_vec())
        }
        Stream::Dolby(stream) => (b"ec-3", b"dec3", stream.dec3().to_vec()),
        Stream::Flac(stream) => (b"fLaC", b"dfLa", stream.dfla().to_vec()),
        Stream::Opus(stream) => (b"Opus", b"dOps", stream.dops().to_vec()),
        _ => return,
    };
    boxes.within(entry_of, |boxes| {
        entry(boxes, (track.rate, track.channels));
        boxes.within(record_of, |boxes| boxes.bytes(&record));
    });
}

fn entry(boxes: &mut Writer, (rate, channels): (u32, u16)) {
    boxes.zeros(6);
    boxes.u16(1);
    boxes.zeros(8);
    boxes.u16(channels);
    boxes.u16(16);
    boxes.u32(0);
    boxes.u32(rate.min(0xFFFF) << 16);
}

fn aac(boxes: &mut Writer, sound: (u32, u16), config: &[u8]) {
    const DECODER: [u8; 6] = [0x40, 0x15, 0, 0, 0, 0];
    const SYNC: [u8; 3] = [6, 1, 2];
    let len = config.len() as u8;
    boxes.within(b"mp4a", |boxes| {
        entry(boxes, sound);
        boxes.full((b"esds", 0, 0), |boxes| {
            boxes.bytes(&[3, 23 + len, 0, 2, 0]);
            boxes.bytes(&[4, 15 + len]);
            boxes.bytes(&DECODER);
            boxes.zeros(7);
            boxes.bytes(&[5, len]);
            boxes.bytes(config);
            boxes.bytes(&SYNC);
        });
    });
}
