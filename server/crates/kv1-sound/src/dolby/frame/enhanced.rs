use super::Frame;
use crate::bits::Bits;

const BLOCKS: [u32; 4] = [1, 2, 3, 6];
const HALF_RATE: u32 = 3;
const ALONE: u32 = 0;
const DEPENDENT: u32 = 1;
const CONVERTED: u32 = 2;

pub(super) fn read(bytes: &[u8]) -> Frame {
    let mut bits = Bits::at(bytes, 16);
    let kind = bits.take(2);
    let part = bits.take(3);
    let mut frame = Frame {
        is_enhanced: true,
        is_dependent: !matches!(kind, ALONE | CONVERTED) || part != 0,
        is_convertible: kind == ALONE,
        size: (bits.take(11) as usize + 1) * 2,
        rate_code: bits.take(2),
        ..Frame::default()
    };
    let second = bits.take(2) as usize;
    let is_halved = frame.rate_code == HALF_RATE;
    (frame.rate, frame.blocks, frame.halved) = if is_halved {
        (second, 6, 1)
    } else {
        (frame.rate_code as usize, BLOCKS[second], 0)
    };
    frame.layout = bits.take(3);
    frame.has_bass = bits.flag();
    describe(&mut bits, &mut frame, kind);
    frame.close(&mut bits)
}

// What it says of itself that is not needed to read its sound, but for how it is
// mixed.
fn describe(bits: &mut Bits<'_>, frame: &mut Frame, kind: u32) {
    frame.version = bits.take(5);
    for _ in 0..frame.programs() {
        bits.skip(5);
        bits.skip_told(8);
    }
    if kind == DEPENDENT && bits.flag() {
        frame.places = bits.take(16);
    }
    if bits.flag() {
        mixing(bits, frame);
    }
    if bits.flag() {
        frame.service = service(bits, frame);
    }
    skip_origin(bits, kind, frame.blocks == 6);
}

// Where the frame comes from, if it was made of a plain one.
fn skip_origin(bits: &mut Bits<'_>, kind: u32, is_whole: bool) {
    match kind {
        ALONE => bits.skip(usize::from(!is_whole)),
        CONVERTED if is_whole || bits.flag() => bits.skip(6),
        _ => {}
    }
}

fn mixing(bits: &mut Bits<'_>, frame: &mut Frame) {
    if frame.layout > 2 {
        bits.skip(2);
    }
    if frame.has_center() {
        bits.skip(3);
        frame.mix.tell_center(bits);
    }
    if frame.has_around() {
        bits.skip(3);
        frame.mix.tell_around(bits);
    }
    if frame.has_bass {
        bits.skip_told(5);
    }
    if frame.is_convertible {
        with_others(bits, frame);
    }
}

// How it is mixed with another stream.
fn with_others(bits: &mut Bits<'_>, frame: &Frame) {
    (0..=frame.programs()).for_each(|_| bits.skip_told(6));
    match bits.take(2) {
        0 => {}
        1 => bits.skip(5),
        2 => bits.skip(12),
        _ => {
            let more = bits.take(5) as usize;
            bits.skip((more + 2) * 8);
        }
    }
    if frame.layout < 2 {
        (0..frame.programs()).for_each(|_| bits.skip_told(14));
    }
    in_each_block(bits, frame.blocks);
}

// Where one block is all there is, nothing says whether each block is told.
fn in_each_block(bits: &mut Bits<'_>, blocks: u32) {
    if blocks == 1 || bits.flag() {
        (0..blocks).for_each(|_| bits.skip_told(5));
    }
}

fn service(bits: &mut Bits<'_>, frame: &Frame) -> u32 {
    let service = bits.take(3);
    bits.skip(2);
    bits.skip(if frame.layout == 2 { 4 } else { 0 });
    bits.skip(if frame.layout >= 6 { 2 } else { 0 });
    (0..frame.programs()).for_each(|_| bits.skip_told(8));
    if frame.halved == 0 {
        bits.skip(1);
    }
    service
}
