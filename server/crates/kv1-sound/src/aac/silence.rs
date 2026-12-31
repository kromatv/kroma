use super::layout::{Element, PAIR, elements};
use crate::bits::Bits;
use crate::writer::Writer;

const END: u32 = 7;
/// What a channel in which nothing is heard says of itself, all of it zero.
const NOTHING: u32 = 22;

/// A frame of AAC in which nothing is heard, for a decoder that was given `config`, or
/// `None` where that does not say which channels it has.
pub fn silent_aac(config: &[u8]) -> Option<Vec<u8>> {
    let mut frame = Writer::default();
    for Element { kind, nth, .. } in elements(&mut Bits::at(config, 0))? {
        frame.put(kind, 3);
        frame.put(nth, 4);
        if kind == PAIR {
            frame.put(0, 1 + NOTHING);
        }
        frame.put(0, NOTHING);
    }
    frame.put(END, 3);
    frame.close();
    Some(frame.bytes().to_vec())
}

#[cfg(test)]
mod tests {
    use super::super::layout::{ALONE, LOW};
    use super::*;

    const fn config(kind: u16, rate: u16, channels: u16) -> [u8; 2] {
        (kind << 11 | rate << 7 | channels << 3).to_be_bytes()
    }

    fn held(config: &[u8]) -> Vec<(u32, u32)> {
        let frame = silent_aac(config).expect("a frame");
        let mut bits = Bits::at(&frame, 0);
        let mut elements = Vec::new();
        while bits.peek(3) != END {
            let (kind, nth) = (bits.take(3), bits.take(4));
            let nothing = if kind == PAIR {
                1 + 2 * NOTHING
            } else {
                NOTHING
            };
            assert!((0..nothing).all(|_| !bits.flag()));
            elements.push((kind, nth));
        }
        elements
    }

    #[test]
    fn a_silent_frame_has_every_channel_the_decoder_expects() {
        let channels = [1, 2, 3, 4, 5, 6, 7].map(|channels| {
            let elements = held(&config(2, 3, channels));
            elements
                .iter()
                .map(|(kind, _)| if *kind == PAIR { 2 } else { 1 })
                .sum::<u32>()
        });

        assert_eq!(channels, [1, 2, 3, 4, 5, 6, 8]);
        assert_eq!(
            held(&config(5, 6, 6)),
            [(ALONE, 0), (PAIR, 0), (PAIR, 1), (LOW, 0)]
        );
    }

    #[test]
    fn channels_told_one_by_one_are_silent_too() {
        let by_ffmpeg = [0x11, 0x80, 0x04, 0xC8, 0x44, 0x00, 0x20, 0x00, 0xC4, 0x0D];

        let with_low = [0x11, 0x80, 0x04, 0xC8, 0x05, 0x01, 0x5C, 0xF8, 0x21, 0x10];

        assert_eq!(
            held(&by_ffmpeg),
            [(PAIR, 0), (ALONE, 0), (ALONE, 1), (PAIR, 1)]
        );
        assert_eq!(
            held(&with_low),
            [(ALONE, 0), (PAIR, 0), (PAIR, 1), (LOW, 0)]
        );
    }

    #[test]
    fn there_is_none_for_a_decoder_not_told_its_channels() {
        for other in [
            config(2, 15, 2),
            config(2, 3, 0),
            config(2, 3, 8),
            config(42, 3, 2),
        ] {
            assert_eq!(silent_aac(&other), None);
        }
        assert_eq!(silent_aac(&[]), None);
    }
}
