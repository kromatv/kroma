use super::super::testing::frame;
use super::*;

const ON: (u32, u32) = (1, 1);
// Copied from line 25 on and made from 49 to 85, in three bands.
const SPAN: [(u32, u32); 6] = [(0, 2), (0, 3), (0, 3), (1, 1), (0, 1), (0, 1)];
// As loud as what is copied.
const AS_LOUD: [(u32, u32); 6] = [(4, 4), (0, 2), (4, 4), (0, 2), (4, 4), (0, 2)];
const NO_NOISE: [(u32, u32); 2] = [(31, 5), (0, 2)];
const SINGLE: usize = 1;

fn single() -> Frame {
    Frame {
        is_enhanced: true,
        layout: 1,
        ..Frame::default()
    }
}

fn read(extension: &mut Extension, fields: &[(u32, u32)], is_first: bool) -> usize {
    let bytes = frame(fields, 64);
    let mut bits = Bits::at(&bytes, 0);
    extension
        .read(&mut bits, (&single(), is_first))
        .expect("a frame that can be read");
    bits.passed()
}

fn made(fields: &[&[(u32, u32)]]) -> Extension {
    let mut extension = Extension::default();
    read(&mut extension, &fields.concat(), true);
    extension
}

fn lines() -> [f32; LINES] {
    std::array::from_fn(|line| line as f32)
}

#[test]
fn high_lines_are_copied_from_the_ones_under_them_and_begin_again() {
    let extension = made(&[&[ON], &SPAN, &NO_NOISE, &AS_LOUD]);
    let mut made = lines();

    extension.make(SINGLE, &mut made, (None, &mut Noise::default()));

    let copied = (0..36).map(|line| (25 + line % 24) as f32);
    assert_eq!(extension.start(), Some(49));
    assert_eq!(made[..49], lines()[..49]);
    assert_eq!(made[49..85], copied.collect::<Vec<f32>>());
    assert!(made[85..].iter().all(|line| *line == 0.0));
}

#[test]
fn each_band_is_as_loud_as_it_is_told() {
    let loudness = [(3, 4), (1, 2), (15, 4), (3, 2), (4, 4), (0, 2)];
    let extension = made(&[&[ON], &SPAN, &[(31, 5), (1, 2)], &loudness]);
    let mut made = [1.0; LINES];

    extension.make(SINGLE, &mut made, (None, &mut Noise::default()));

    let expected = [5.0 / 16.0, 6.0 / 65_536.0, 1.0 / 8.0];
    for (band, expected) in made[49..85].chunks(12).zip(expected) {
        assert!(
            band.iter().all(|line| (line - expected).abs() < 1e-7),
            "{band:?}"
        );
    }
}

#[test]
fn noise_takes_the_place_of_a_copy_and_leaves_it_as_loud() {
    let extension = made(&[&[ON], &SPAN, &[(0, 5), (0, 2)], &AS_LOUD]);
    let mut noise = Noise::default();
    let mut squares = [0f32; 3];
    let mut mean = [0f32; 3];

    for _ in 0..200 {
        let mut lines = [2.0; LINES];
        extension.make(SINGLE, &mut lines, (None, &mut noise));
        for (band, lines) in lines[49..85].chunks(12).enumerate() {
            squares[band] += lines.iter().map(|line| line * line).sum::<f32>() / 2400.0;
            mean[band] += lines.iter().sum::<f32>() / 2400.0;
        }
    }

    for (band, middle) in [55.0, 67.0, 79.0].into_iter().enumerate() {
        let copied = 2.0 * (1.0 - middle / 85.0f32).sqrt();
        assert!((squares[band] / 4.0 - 1.0).abs() < 0.08, "{squares:?}");
        assert!((mean[band] - copied).abs() < 0.1, "{mean:?}, not {copied}");
    }
}

#[test]
fn the_edges_where_a_copy_begins_are_softened() {
    let extension = made(&[&[ON], &SPAN, &NO_NOISE, &AS_LOUD]);
    let mut lines = [1.0; LINES];

    extension.make(SINGLE, &mut lines, (Some(14), &mut Noise::default()));

    let expected = [0.5, 0.25, 0.125, 0.25, 0.5];
    let is_soft = |at: usize| {
        lines[at..at + 5]
            .iter()
            .zip(expected)
            .all(|(a, b)| (a - b).abs() < 1e-6)
    };
    assert!(is_soft(47) && is_soft(71));
    assert!(
        lines[52..71]
            .iter()
            .chain(&lines[76..85])
            .all(|line| *line == 1.0)
    );
}

#[test]
fn a_block_that_says_nothing_new_keeps_what_was_told() {
    let mut extension = made(&[&[ON], &SPAN, &NO_NOISE, &AS_LOUD]);

    assert_eq!(read(&mut extension, &[(0, 1), (0, 1)], false), 2);

    let mut made = lines();
    extension.make(SINGLE, &mut made, (None, &mut Noise::default()));
    assert_eq!(made[49], 25.0);
}

#[test]
fn a_new_frame_tells_its_loudness_again() {
    let mut extension = made(&[&[ON], &SPAN, &NO_NOISE, &AS_LOUD]);
    extension.begin();

    let told = [&[(0, 1)][..], &NO_NOISE, &AS_LOUD].concat();

    assert_eq!(read(&mut extension, &told, false), 1 + 7 + 18);
}

#[test]
fn far_edges_are_two_steps_apart() {
    let span = [(3, 2), (7, 3), (7, 3), (1, 1), (0, 5)];
    let extension = made(&[&[ON], &span, &NO_NOISE]);

    assert_eq!(
        (extension.from, extension.start, extension.end),
        (61, 157, 229)
    );
    assert_eq!(extension.bands.sizes(), [12; 6]);
}

#[test]
fn it_can_be_turned_off_and_is_never_there_in_a_plain_frame() {
    let mut extension = made(&[&[ON], &SPAN, &NO_NOISE, &AS_LOUD]);
    assert!(extension.is_made[SINGLE]);

    assert_eq!(read(&mut extension, &[(1, 1), (0, 1)], false), 2);

    assert_eq!(
        (extension.start(), extension.is_made[SINGLE]),
        (None, false)
    );
    let mut extension = made(&[&[ON], &SPAN, &NO_NOISE, &AS_LOUD]);
    let plain = Frame {
        is_enhanced: false,
        ..single()
    };
    extension.read(&mut Bits::at(&[], 0), (&plain, true));
    assert_eq!(
        (extension.start(), extension.is_made[SINGLE]),
        (None, false)
    );
}

#[test]
fn a_span_that_ends_before_it_begins_cannot_be_read() {
    let bytes = frame(&[ON, (0, 2), (7, 3), (0, 3), (0, 1)], 16);

    let mut extension = Extension::default();

    let read = extension.read(&mut Bits::at(&bytes, 0), (&single(), true));

    assert_eq!((read, extension.start()), (None, None));
}

#[test]
fn a_band_longer_than_what_is_copied_begins_again_within() {
    const ONE_BAND: [(u32, u32); 6] = [(0, 2), (0, 3), (0, 3), (1, 1), (1, 1), (1, 1)];
    let extension = made(&[&[ON], &ONE_BAND, &NO_NOISE, &AS_LOUD[..2]]);
    let mut made = lines();

    extension.make(SINGLE, &mut made, (None, &mut Noise::default()));

    let copied = (0..36).map(|line| (25 + line % 24) as f32);
    assert_eq!(extension.bands.sizes(), [36]);
    assert_eq!(made[49..85], copied.collect::<Vec<f32>>());
}

#[test]
fn a_channel_is_told_its_loudness_once_its_lines_are_made() {
    let stereo = Frame {
        layout: 2,
        ..single()
    };
    let loudness = [&NO_NOISE[..], &AS_LOUD].concat();
    let one = [&[ON, (1, 1), (0, 1)][..], &SPAN, &loudness].concat();
    let both = [
        &[(1, 1), ON, (1, 1), (1, 1)][..],
        &SPAN,
        &[(0, 1)],
        &loudness,
    ]
    .concat();
    let mut extension = Extension::default();
    let mut taken = |told: &[(u32, u32)], is_first| {
        let bytes = frame(told, 64);
        let mut bits = Bits::at(&bytes, 0);
        let read = extension.read(&mut bits, (&stereo, is_first));
        read.map(|()| (bits.passed(), extension.is_made[2]))
    };

    assert_eq!(taken(&one, true), Some((3 + 11 + 25, false)));
    assert_eq!(taken(&both, false), Some((4 + 11 + 1 + 25, true)));
}

#[test]
fn a_band_is_partly_noise_and_partly_a_copy() {
    const TWICE_AS_LOUD: (u32, u32) = (3 << 2, 6);
    let extension = made(&[&[ON], &SPAN, &[(16, 5), (0, 2)], &[TWICE_AS_LOUD; 3]]);

    let noise = 55.0 / 85.0 - 0.5f32;
    let expected = [2.0 * (3.0 * noise).sqrt(), 2.0 * (1.0 - noise).sqrt()];
    let told = [&extension.noise, &extension.copied].map(|all| all[SINGLE][0]);
    let mut both = told.iter().zip(expected);
    assert!(
        both.all(|(told, expected)| (told - expected).abs() < 1e-6),
        "{told:?}"
    );
}
