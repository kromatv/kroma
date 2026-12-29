use super::*;
use crate::opus::testing::{packets, sound};

const EACH: usize = 61;

fn read(channels: usize, packets: &[&[u8]]) -> Vec<Vec<f32>> {
    let mut substream = Substream::new(channels);
    let mut sound = vec![Vec::new(); channels];
    for packet in packets {
        let (packet, _) = Packet::read(packet, false).expect("a packet");
        substream.read(&packet, &mut sound);
    }
    sound
}

fn furthest_jump(sound: &[f32]) -> f32 {
    let jumps = sound.windows(2).map(|two| (two[1] - two[0]).abs());
    jumps.fold(0.0, f32::max)
}

#[test]
fn every_kind_of_frame_is_read_as_the_makers_of_opus_do() {
    let mut substream = Substream::new(2);
    let mut made = vec![Vec::new(); 2];

    let states: Vec<(u32, u32)> = packets()
        .iter()
        .map(|coded| {
            let (packet, _) = Packet::read(coded.bytes, false).expect("a packet");
            substream.read(&packet, &mut made);
            (substream.state, coded.state)
        })
        .collect();

    assert!(states.iter().all(|(state, coded)| state == coded));
    let few = made[0].iter().zip(&made[1]).step_by(EACH);
    for (at, ((left, right), coded)) in few.zip(sound()).enumerate() {
        for (sample, coded) in [(left, coded[0]), (right, coded[1])] {
            let sample = sample.clamp(-32_768.0, 32_767.0);
            assert!((sample - coded).abs() < 0.6, "{sample} for {coded} at {at}");
        }
    }
    assert_eq!(made[0].len().div_ceil(EACH), sound().len());
}

#[test]
fn a_reader_of_one_channel_hears_the_middle_of_two() {
    let coded = packets();
    let large = coded.iter().filter(|coded| coded.bytes.len() == 500);
    let coded: Vec<&[u8]> = large.map(|coded| coded.bytes).collect();

    let one = read(1, &coded);
    let two = read(2, &coded);

    assert_eq!(one[0].len(), 1920);
    for (middle, (left, right)) in one[0].iter().zip(two[0].iter().zip(&two[1])) {
        assert!((middle - 0.5 * (left + right)).abs() < 0.5);
    }
}

#[test]
fn a_lost_frame_lets_the_sound_down_to_nothing() {
    for kind in [1, 13, 31] {
        let coded = packets();
        let of_a_kind = coded.iter().filter(|coded| coded.bytes[0] >> 3 == kind);
        let mut coded: Vec<&[u8]> = of_a_kind.map(|coded| coded.bytes).take(2).collect();
        let lost = [coded[1][0] & 0xFC];
        coded.push(&lost);

        let sound = read(2, &coded);

        let length = sound[0].len();
        let lasting = length / 3;
        assert!(
            sound[0][length - lasting + 240..]
                .iter()
                .all(|sample| sample.abs() < 1.0)
        );
        let usual = furthest_jump(&sound[0][lasting..length - lasting]);
        assert!(
            furthest_jump(&sound[0][length - lasting - 1..]) <= usual,
            "{kind}"
        );
    }
}

#[test]
fn speech_that_music_follows_without_a_joint_is_let_down() {
    let coded = packets();
    let last_speech = coded
        .iter()
        .position(|coded| coded.bytes[0] >> 3 == 1)
        .expect("speech");
    let music = coded
        .iter()
        .find(|coded| coded.bytes[0] >> 3 == 16)
        .expect("music");

    let sound = read(
        1,
        &[
            coded[last_speech].bytes,
            coded[last_speech + 1].bytes,
            music.bytes,
        ],
    );

    let usual = furthest_jump(&sound[0][960..1920]);
    assert!(furthest_jump(&sound[0][1919..]) <= usual);
}

#[test]
fn music_that_speech_follows_without_a_joint_goes_on_to_its_end() {
    let coded = packets();
    let of_a_kind = |kind| {
        coded
            .iter()
            .filter(move |coded| coded.bytes[0] >> 3 == kind)
    };
    let music = of_a_kind(31).nth(1).expect("music").bytes;
    let speech = coded[0].bytes;

    let joined = read(1, &[music, speech]);
    let apart = read(1, &[speech]);

    let end: Vec<f32> = joined[0][960..]
        .iter()
        .zip(&apart[0])
        .map(|(sample, alone)| sample - alone)
        .collect();
    assert!(end[..FADE].iter().any(|sample| sample.abs() > 1.0));
    assert!(end[2 * FADE..].iter().all(|sample| sample.abs() < 1.0));
}

#[test]
fn a_joint_that_does_not_fit_its_frame_is_none() {
    let whole = [0xFF; 6];
    let mut packed = Packed::new(&whole);

    let joint = Joint::read(&mut packed, &whole, Mode::Music);

    assert!(joint.is_none());
}
