//! A second of sound that goes through every kind of frame Opus has, coded and
//! read by its makers' own library: made out of tones and noise.

const PACKETS: &[u8] = include_bytes!("testing/every.packets");
const SOUND: &[u8] = include_bytes!("testing/every.sound");

/// A packet, and what the range of its reader is once all of it is read.
pub(super) struct Coded {
    pub(super) state: u32,
    pub(super) bytes: &'static [u8],
}

pub(super) fn packets() -> Vec<Coded> {
    let mut rest = PACKETS;
    let mut packets = Vec::new();
    while let Some((head, more)) = rest.split_first_chunk::<6>() {
        let [s0, s1, state @ ..] = *head;
        let (bytes, more) = more.split_at(u16::from_le_bytes([s0, s1]).into());
        packets.push(Coded {
            state: u32::from_le_bytes(state),
            bytes,
        });
        rest = more;
    }
    packets
}

/// The left and the right of one sample in 61.
pub(super) fn sound() -> Vec<[f32; 2]> {
    let (samples, _) = SOUND.as_chunks::<4>();
    let pair = |[l0, l1, r0, r1]: &[u8; 4]| {
        [[*l0, *l1], [*r0, *r1]].map(|bytes| f32::from(i16::from_le_bytes(bytes)))
    };
    samples.iter().map(pair).collect()
}
