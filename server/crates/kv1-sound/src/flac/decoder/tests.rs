use super::*;
use crate::bits::testing::written;

const CONFIG: &[u8] = b"fLaC\x80\0\0\x22\x01\0\x01\0\0\0\0\0\0\0\x0B\xB8\x03\x70\0\0\0\0";

fn decoder() -> Decoder<2> {
    let config = [CONFIG, &[0; 16]].concat();
    Decoder::<2>::new(&Stream::of(&config).expect("a stream"))
}

// A frame of 256 samples whose channels are each one sample all along.
fn frame([channels, depth]: [u32; 2], samples: &[(u32, u32)]) -> Vec<u8> {
    let head = [
        (0xFFF8, 16),
        (8, 4),
        (10, 4),
        (channels, 4),
        (depth, 3),
        (0, 1),
        (0, 16),
    ];
    let each = samples.iter().flat_map(|sample| [(0, 8), *sample]);
    let mut frame = written(&head.into_iter().chain(each).collect::<Vec<_>>());
    let check =
        (0..=u16::MAX).find(|check| is_intact(&[&frame[..], &check.to_be_bytes()].concat()));
    frame.extend(check.expect("a check").to_be_bytes());
    frame
}

fn heard(frame: &[u8]) -> [f32; 2] {
    let mut sound = Vec::new();
    decoder().read(frame, &mut sound);
    assert_eq!(sound.len(), 512);
    let (pairs, _) = sound.as_chunks::<2>();
    assert!(pairs.iter().all(|pair| *pair == pairs[0]));
    pairs[0]
}

#[test]
fn two_channels_are_set_apart_whichever_way_they_are_held() {
    let two = |channels, first: (u32, u32), second| heard(&frame([channels, 4], &[first, second]));

    assert_eq!(two(1, (300, 16), (100, 16)), [300.0, 100.0]);
    assert_eq!(two(8, (300, 16), (200, 17)), [300.0, 100.0]);
    assert_eq!(two(9, (200, 17), (100, 16)), [300.0, 100.0]);
    assert_eq!(two(10, (200, 16), (201, 17)), [301.0, 100.0]);
}

#[test]
fn a_sample_is_as_loud_however_deep_it_is() {
    assert_eq!(heard(&frame([1, 1], &[(1, 8), (2, 8)])), [256.0, 512.0]);
    assert_eq!(heard(&frame([1, 6], &[(256, 24), (128, 24)])), [1.0, 0.5]);
    assert_eq!(heard(&frame([1, 0], &[(256, 24), (128, 24)])), [1.0, 0.5]);
}

#[test]
fn every_channel_has_its_place_in_the_room() {
    let one = |channels: u32, at: u32| {
        let samples: Vec<_> = (0..channels)
            .map(|nth| (u32::from(nth == at) << 14, 16))
            .collect();
        heard(&frame([channels - 1, 4], &samples)).map(|side| (side * 100.0 / 16_384.0).round())
    };

    assert_eq!(one(1, 0), [71.0, 71.0]);
    assert_eq!(
        [0, 1, 2].map(|at| one(3, at)),
        [[100.0, 0.0], [0.0, 100.0], [71.0, 71.0]]
    );
    assert_eq!([2, 3].map(|at| one(4, at)), [[71.0, 0.0], [0.0, 71.0]]);
    assert_eq!(
        [2, 3, 4].map(|at| one(5, at)),
        [[71.0, 71.0], [71.0, 0.0], [0.0, 71.0]]
    );
    assert_eq!(
        [3, 4, 5].map(|at| one(6, at)),
        [[0.0, 0.0], [71.0, 0.0], [0.0, 71.0]]
    );
    assert_eq!(
        [3, 4, 5].map(|at| one(7, at)),
        [[0.0, 0.0], [50.0, 50.0], [71.0, 0.0]]
    );
    assert_eq!(
        [5, 6, 7].map(|at| one(8, at)),
        [[0.0, 71.0], [71.0, 0.0], [0.0, 71.0]]
    );
}

#[test]
fn a_damaged_frame_is_silent_and_as_long() {
    let mut damaged = frame([1, 4], &[(300, 16), (100, 16)]);
    damaged[8] ^= 1;

    assert_eq!(heard(&damaged), [0.0, 0.0]);
    assert_eq!(heard(&[]), [0.0, 0.0]);
}

#[test]
fn a_frame_deeper_than_any_film_is_silent() {
    assert_eq!(heard(&frame([1, 7], &[(300, 32), (100, 32)])), [0.0, 0.0]);
}
