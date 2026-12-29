use super::MOST;
use super::restart::Restart;
use crate::bits::testing::written;

/// Bits, each a value and how many it takes.
pub(crate) type Fields = Vec<(u32, u32)>;

const SYNC: [(u32, u32); 9] = [
    (0xF872_6FBA, 32),
    (0, 4),
    (0, 8),
    (0b01111, 5),
    (0, 2),
    (0b0_0000_0100_1111, 13),
    (0xB752, 16),
    (0, 32),
    (0, 16),
];

/// A unit of these layers, all of them checked, which says what it is part of where
/// `is_first`.
pub(crate) fn unit(is_first: bool, layers: &[Fields]) -> Vec<u8> {
    let layers: Vec<Vec<u8>> = layers.iter().map(checked).collect();
    let mut end = 0;
    let places = layers.iter().map(|layer| {
        end += layer.len() as u32 / 2;
        [(0, 1), (u32::from(!is_first), 1), (0b10, 2), (end, 12)]
    });
    let places = written(&places.flatten().collect::<Vec<_>>());
    let sync = match is_first {
        true => written(
            &[
                &SYNC[..],
                &[(layers.len() as u32, 4), (0, 28), (0, 32), (0, 32)],
            ]
            .concat(),
        ),
        false => Vec::new(),
    };
    let rest = [sync, places.clone(), layers.concat()].concat();
    let size = (rest.len() as u32 + 4) / 2;
    let sum = |nibble| {
        let head = written(&[(nibble, 4), (size, 12), (0, 16)]);
        head.iter().chain(&places).fold(0, |sum, byte| sum ^ byte)
    };
    let nibble = (0..16).find(|nibble| (sum(*nibble) >> 4 ^ sum(*nibble)) & 0xF == 0xF);
    let head = written(&[(nibble.expect("a parity"), 4), (size, 12), (0, 16)]);
    [head, rest].concat()
}

fn checked(fields: &Fields) -> Vec<u8> {
    let mut layer = written(fields);
    layer.resize(layer.len().next_multiple_of(2), 0);
    let parity = layer.iter().fold(0xA9, |sum, byte| sum ^ byte);
    let (last, rest) = layer.split_last().expect("a layer");
    let check = rest.iter().fold(0x3C, |check, byte| {
        left_of(0x163, u32::from(check ^ byte) << 8, 16)
    });
    let check = check ^ last;
    layer.extend([parity, check]);
    layer
}

// What is left of the lowest `width` bits of `value`, divided without carrying.
fn left_of(divisor: u32, value: u32, width: u32) -> u8 {
    let left = (8..width)
        .rev()
        .fold(value, |left, bit| match left >> bit & 1 {
            1 => left ^ divisor << (bit - 8),
            _ => left,
        });
    left as u8
}

/// What a layer begins with, from the flags that say so to the check it ends with.
pub(super) fn begun(restart: &Restart) -> Fields {
    let mut fields = vec![
        (0x18F5, 13),
        (u32::from(!restart.has_noise_channels), 1),
        (0, 16),
        (*restart.coded.start() as u32, 4),
        (*restart.coded.end() as u32, 4),
        (restart.mixed as u32, 4),
        (restart.noise, 4),
        (restart.seed, 23),
        (0, 19),
        (u32::from(restart.is_checked), 1),
        (0, 24),
    ];
    fields.extend(
        restart.places[..=restart.mixed]
            .iter()
            .map(|place| (*place as u32, 6)),
    );
    let bits = fields
        .iter()
        .flat_map(|(value, width)| (0..*width).rev().map(move |bit| value >> bit & 1));
    let check = bits.fold(0, |check, bit| {
        u32::from(left_of(0x11D, check << 1 | bit, 9))
    });
    fields.push((check, 8));
    fields.insert(0, (0b11, 2));
    fields
}

/// Two channels that no other are mixed into.
pub(super) fn stereo() -> Restart {
    let mut places = [0; MOST];
    places[1] = 1;
    Restart {
        coded: 0..=1,
        mixed: 1,
        has_noise_channels: true,
        noise: 0,
        seed: 0,
        is_checked: false,
        places,
    }
}

/// What a block has where nothing changes with it.
pub(super) const NO_CHANGE: (u32, u32) = (0, 1);

/// A unit a track may begin with: a mix of two channels, and nothing in it.
pub(crate) fn opening() -> Vec<u8> {
    unit(true, &[[begun(&stereo()), vec![(0, 32)]].concat()])
}
