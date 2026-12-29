use super::*;
use crate::opus::testing::packets;

const HEAD: [u8; 19] = *b"OpusHead\x01\x02\0\0\0\0\0\0\0\0\0";

fn head(channels: u8, family: u8, table: &[u8]) -> Vec<u8> {
    let mut head = HEAD.to_vec();
    (head[9], head[18]) = (channels, family);
    head.extend(table);
    head
}

// The same frame, in a packet that says where it ends.
fn ended(packet: &[u8]) -> Vec<u8> {
    let size = packet.len() - 1;
    let told = match size {
        0..252 => vec![size as u8],
        _ => vec![252 + (size % 4) as u8, ((size - 252) / 4) as u8],
    };
    [&packet[..1], &told, &packet[1..]].concat()
}

fn loud() -> &'static [u8] {
    let packets = packets();
    packets
        .iter()
        .rfind(|coded| coded.bytes.len() == 500)
        .expect("a loud packet")
        .bytes
}

fn quiet() -> &'static [u8] {
    packets()[0].bytes
}

fn read(config: &[u8], sample: &[u8]) -> Vec<f32> {
    let stream = Stream::of(config, sample).expect("a stream");
    let mut sound = vec![7.0; 2];
    Decoder::<2>::new(&stream).read(sample, &mut sound);
    assert_eq!(&sound[..2], [7.0; 2]);
    sound.split_off(2)
}

fn side(sound: &[f32], side: usize) -> Vec<f32> {
    sound.iter().skip(side).step_by(2).copied().collect()
}

#[test]
fn two_channels_are_the_left_and_the_right() {
    let sound = read(&HEAD, loud());
    let swapped = read(&head(2, 1, &[1, 1, 1, 0]), loud());

    assert_eq!(sound.len(), 1920);
    assert!(side(&sound, 0).iter().any(|sample| sample.abs() > 1000.0));
    assert_ne!(side(&sound, 0), side(&sound, 1));
    assert_eq!(
        [side(&swapped, 1), side(&swapped, 0)],
        [side(&sound, 0), side(&sound, 1)]
    );
}

#[test]
fn each_stream_goes_where_its_channels_are() {
    let sample = [ended(loud()), quiet().to_vec()].concat();
    let table = [2, 1, SILENT, 2, SILENT, 0, SILENT, 1];

    let sound = read(&head(6, 1, &table), &sample);

    let [pair, alone] = [read(&HEAD, loud()), read(&head(1, 0, &[]), quiet())];
    let behind: Vec<f32> = side(&pair, 0)
        .iter()
        .map(|sample| sample * std::f32::consts::FRAC_1_SQRT_2)
        .collect();
    let near = |one: &[f32], other: &[f32]| {
        assert!(
            one.iter()
                .zip(other)
                .all(|(one, other)| (one - other).abs() < 0.01)
        );
    };
    let left: Vec<f32> = side(&alone, 0)
        .iter()
        .zip(&behind)
        .map(|(center, behind)| center + behind)
        .collect();
    near(&side(&sound, 0), &left);
    near(&side(&sound, 1), &side(&alone, 1));
}

#[test]
fn a_track_may_be_louder_than_its_streams() {
    let mut config = HEAD.to_vec();
    config[16..18].copy_from_slice(&1541i16.to_le_bytes());

    let [usual, louder] = [&HEAD[..], &config].map(|config| read(config, loud()));

    let twice = usual.iter().zip(&louder);
    assert!(
        twice
            .into_iter()
            .all(|(usual, louder)| (2.0 * usual - louder).abs() < 10.0)
    );
}

#[test]
fn what_is_damaged_is_silent_and_as_long() {
    let stream = Stream::of(&HEAD, loud()).expect("a stream");
    let mut decoder = Decoder::<2>::new(&stream);
    let mut sound = Vec::new();

    decoder.read(&[31 << 3 | 1, 0], &mut sound);
    decoder.read(&[], &mut sound);
    decoder.read(&[16 << 3, 0, 0, 0], &mut sound);

    assert_eq!(sound.len(), 3 * 1920);
    assert!(sound[..2 * 1920].iter().all(|sample| *sample == 0.0));
}
