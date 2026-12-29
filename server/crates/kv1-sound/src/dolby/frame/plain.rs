use super::{Frame, Mix};
use crate::bits::Bits;

const KBPS: [u32; 19] = [
    32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384, 448, 512, 576, 640,
];
// The version that says again, and more finely, how loud channels go into two.
const TELLS_MORE: u32 = 6;
const SLOWER_FROM: u32 = 8;

pub(super) fn read(bytes: &[u8]) -> Option<Frame> {
    let mut bits = Bits::at(bytes, 32);
    let rate_code = bits.take(2);
    let size_code = bits.take(6);
    let version = bits.take(5);
    let mut frame = Frame {
        size: size(rate_code, size_code)?,
        blocks: 6,
        rate_code,
        rate: rate_code as usize,
        halved: version.saturating_sub(SLOWER_FROM),
        version,
        service: bits.take(3),
        layout: bits.take(3),
        size_code,
        ..Frame::default()
    };
    frame.mix = mix(&mut bits, &frame);
    frame.has_bass = bits.flag();
    for _ in 0..frame.programs() {
        bits.skip(5);
        [8, 8, 7].into_iter().for_each(|told| bits.skip_told(told));
    }
    bits.skip(2);
    if bits.flag() {
        more(&mut bits, &mut frame);
    }
    bits.skip_told(14);
    Some(frame.close(&mut bits))
}

pub(super) fn size(rate_code: u32, size_code: u32) -> Option<usize> {
    let kbps = *KBPS.get(size_code as usize / 2)?;
    let words = match rate_code {
        0 => kbps * 2,
        1 => kbps * 96_000 / 44_100 + (size_code & 1),
        2 => kbps * 3,
        _ => return None,
    };
    Some(words as usize * 2)
}

fn mix(bits: &mut Bits<'_>, frame: &Frame) -> Mix {
    const CENTERS: [usize; 4] = [4, 5, 6, 5];
    const AROUND: [usize; 4] = [4, 6, 7, 6];
    let mut mix = Mix::default();
    if frame.has_center() {
        mix.center = CENTERS[bits.take(2) as usize];
    }
    if frame.has_around() {
        mix.around = AROUND[bits.take(2) as usize];
    }
    if frame.layout == 2 {
        bits.skip(2);
    }
    mix
}

fn more(bits: &mut Bits<'_>, frame: &mut Frame) {
    bits.skip(8);
    let mut mix = Mix::default();
    mix.tell_center(bits);
    mix.tell_around(bits);
    if frame.version == TELLS_MORE {
        frame.mix = mix;
    }
}
