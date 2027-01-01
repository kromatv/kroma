use kv1_sound::Form;

use super::*;
use crate::track::testing::track;
use crate::track::{Codec, Track};

fn holds(init: &[u8], part: &[u8]) -> bool {
    init.windows(part.len()).any(|found| found == part)
}

fn given<'a>(picture: &'a Track, sounds: Vec<Heard<'a>>) -> Given<'a> {
    Given {
        anew: None,
        picture,
        sounds,
        texts: Vec::new(),
        lasting: None,
    }
}

fn h265(arrays: u8) -> Track {
    let mut config = vec![1; 23];
    config[22] = arrays;
    Track {
        config,
        ..track(Codec::H265)
    }
}

#[test]
fn a_picture_says_its_codec_its_size_and_all_the_file_says_of_it() {
    let picture = Track {
        config: b"record".to_vec(),
        described: b"\0\0\0\x0Ccolrnclx".to_vec(),
        ..track(Codec::H264)
    };

    let init = init(&given(&picture, Vec::new()));

    assert!(holds(&init, b"\0\0\0\x0EavcCrecord\0\0\0\x0Ccolrnclx"));
    assert!(holds(&init, &[0x07, 0x80, 0x04, 0x38]));
    assert!(!holds(&init, b"soun"));
}

#[test]
fn an_h265_picture_is_named_by_where_its_sets_are() {
    assert!(holds(&init(&given(&h265(3), Vec::new())), b"hvc1"));
    assert!(holds(&init(&given(&h265(0), Vec::new())), b"hev1"));
}

#[test]
fn sound_kept_as_it_is_says_so() {
    let sound = Track {
        config: vec![0x11, 0x90],
        channels: 6,
        ..track(Codec::Aac)
    };
    let heard = Heard::Kept {
        track: &sound,
        stream: None,
    };

    let init = init(&given(&track(Codec::Av1), vec![heard]));

    assert!(holds(&init, &[5, 2, 0x11, 0x90, 6, 1, 2]));
    assert!(holds(&init, &[0, 6, 0, 16, 0, 0, 0, 0, 0xBB, 0x80, 0, 0]));
}

#[test]
fn sound_made_here_is_stereo() {
    let sound = Track {
        rate: 44_100,
        channels: 6,
        ..track(Codec::Eac3)
    };
    let heard = Heard::Made {
        track: &sound,
        form: Form::Stereo,
    };

    let init = init(&given(&track(Codec::Av1), vec![heard]));

    assert!(holds(&init, &[5, 2, 0x12, 0x10, 6, 1, 2]));
    assert!(holds(&init, &[0, 2, 0, 16, 0, 0, 0, 0, 0xAC, 0x44, 0, 0]));
}

#[test]
fn sound_made_for_a_home_cinema_says_its_six_channels() {
    let sound = Track {
        channels: 8,
        ..track(Codec::TrueHd)
    };
    let heard = Heard::Made {
        track: &sound,
        form: Form::Cinema,
    };

    let init = init(&given(&track(Codec::Av1), vec![heard]));

    assert!(holds(&init, b"\0\0\0\x2Fac-3"));
    assert!(holds(&init, &[0, 6, 0, 16, 0, 0, 0, 0, 0xBB, 0x80, 0, 0]));
    assert!(holds(&init, b"\0\0\0\x0Bdac3\x10\x3E\x40"));
}

#[test]
fn sound_made_for_a_room_in_aac_says_its_six_channels() {
    let sound = track(Codec::Eac3);
    let heard = Heard::Made {
        track: &sound,
        form: Form::Room,
    };

    let init = init(&given(&track(Codec::Av1), vec![heard]));

    assert!(holds(&init, b"mp4a"));
    assert!(holds(&init, &[0, 6, 0, 16, 0, 0, 0, 0, 0xBB, 0x80, 0, 0]));
    assert!(holds(&init, &[5, 2, 0x11, 0xB0, 6, 1, 2]));
}

#[test]
fn a_picture_no_box_is_known_for_is_not_named() {
    assert_eq!(crate::fragment::named(&track(Codec::Other)), None);
    assert_eq!(crate::fragment::named(&track(Codec::H264)), None);
}

#[test]
fn a_film_kept_as_a_file_says_how_long_it_lasts_and_what_each_track_is_in() {
    let french = Track {
        language: *b"fra",
        ..track(Codec::Eac3)
    };
    let sounds = [&french, &french].map(|track| Heard::Made {
        track,
        form: Form::Stereo,
    });
    let kept = Given {
        texts: vec![*b"eng"],
        lasting: Some(7000),
        ..given(&french, sounds.into())
    };

    let init = init(&kept);

    let count = |part: &[u8]| {
        init.windows(part.len())
            .filter(|found| *found == part)
            .count()
    };
    assert_eq!(count(b"mehd\x01\0\0\0\0\0\0\0\0\0\x1B\x58"), 1);
    assert_eq!(
        (count(&[0x1A, 0x41, 0, 0]), count(&[0x15, 0xC7, 0, 0])),
        (2, 1)
    );
    assert_eq!((count(b"trak"), count(b"trex"), count(b"tx3g")), (4, 4, 1));
}

#[test]
fn a_vp9_picture_is_named() {
    let picture = Track {
        config: b"record".to_vec(),
        ..track(Codec::Vp9)
    };

    let init = init(&given(&picture, Vec::new()));

    assert!(holds(&init, b"vp09") && holds(&init, b"vpcCrecord"));
}

#[test]
fn sound_no_box_is_known_for_is_not_described() {
    const HEADER: [u8; 17] = [
        0x7F, 0xFE, 0x80, 0x01, 0xFC, 0x1C, 0x05, 0xF0, 0xB7, 0, 0, 0, 0, 0, 0, 0, 0,
    ];
    let sound = track(Codec::Dts);
    let stream = kv1_sound::dts::Stream::of(&HEADER).expect("the start of a frame");
    let heard = Heard::Kept {
        track: &sound,
        stream: Some(&kv1_sound::Stream::Dts(stream)),
    };

    let init = init(&given(&track(Codec::Av1), vec![heard]));

    assert!(holds(&init, b"stsd\0\0\0\0\0\0\0\x01\0\0\0\x10stts"));
}
