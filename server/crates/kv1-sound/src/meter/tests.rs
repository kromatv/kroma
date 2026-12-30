use std::f64::consts::PI;

use super::*;

const RATE: u32 = 48_000;
/// Enough for a tone of 1 kHz, and four times less to go through.
const LOW_RATE: u32 = 12_000;
const HERTZ: f64 = 1000.0;
const LEFT: usize = 0;
const MIDDLE: usize = 1;
const RIGHT: usize = 2;
const AROUND: [usize; 2] = [3, 4];
const BASS: usize = 5;

struct AsItIs;

impl Reader for AsItIs {
    fn read(&mut self, sample: &[u8], sound: &mut Vec<f32>) {
        let (samples, _) = sample.as_chunks::<4>();
        sound.extend(samples.iter().map(|bytes| f32::from_le_bytes(*bytes)));
    }
}

/// So many seconds of a tone, as many decibels under full scale as each speaker
/// says.
struct Tone {
    lasting: f64,
    speakers: Vec<(usize, f64)>,
}

impl Tone {
    fn in_front(lasting: f64, decibels: f64) -> Self {
        Self {
            lasting,
            speakers: vec![(LEFT, decibels), (RIGHT, decibels)],
        }
    }

    fn bytes(&self, (rate, hertz, late): (u32, f64, f64)) -> Vec<u8> {
        const RISING: f64 = 0.01;
        let mut sound = Vec::new();
        for at in 0..(self.lasting * f64::from(rate)) as usize {
            let at = at as f64 / f64::from(rate);
            let wave = (2.0 * PI * (hertz * at + late)).sin() * (at / RISING).min(1.0);
            let mut moment = [0f32; CINEMA];
            for (speaker, decibels) in &self.speakers {
                moment[*speaker] = (wave * LOUDEST * 10f64.powf(decibels / 20.0)) as f32;
            }
            sound.extend(moment.into_iter().flat_map(f32::to_le_bytes));
        }
        sound
    }
}

fn heard(tones: &[Tone], (rate, hertz, late): (u32, f64, f64)) -> Loudness {
    const BLOCK: usize = 1000 * CINEMA * size_of::<f32>();
    let mut meter = Meter::of(Box::new(AsItIs), rate);
    for tone in tones {
        let sound = tone.bytes((rate, hertz, late));
        meter.hear(sound.chunks(BLOCK));
    }
    meter.loudness()
}

fn of(tones: &[Tone]) -> Loudness {
    heard(tones, (LOW_RATE, HERTZ, 0.0))
}

fn is_near(one: f64, other: f64, within: f64) -> bool {
    (one - other).abs() <= within
}

#[test]
fn a_tone_in_both_front_speakers_is_as_loud_as_it_says_at_any_rate() {
    for rate in [44_100, 48_000, 96_000] {
        for decibels in [-23.0, -33.0] {
            let loudness = heard(&[Tone::in_front(2.0, decibels)], (rate, HERTZ, 0.0));

            assert!(is_near(loudness.all, decibels, 0.1), "{rate} {loudness:?}");
        }
    }
}

#[test]
fn low_tones_count_less_and_high_ones_more() {
    let at = |hertz| heard(&[Tone::in_front(2.0, -23.0)], (RATE, hertz, 0.0)).all;

    let heard = [25.0, 38.0, 100.0, 10_000.0].map(at);

    for (all, expected) in heard.into_iter().zip([-34.1, -29.7, -24.8, -19.6]) {
        assert!(is_near(all, expected, 0.1), "{heard:?}");
    }
}

#[test]
fn parts_much_quieter_than_the_rest_do_not_count() {
    let quiet_ends = [(10.0, -36.0), (60.0, -23.0), (10.0, -36.0)];
    let silent_ends = [
        (10.0, -72.0),
        (10.0, -36.0),
        (60.0, -23.0),
        (10.0, -36.0),
        (10.0, -72.0),
    ];
    let all_count = [(20.0, -26.0), (20.1, -20.0), (20.0, -26.0)];

    for parts in [&quiet_ends[..], &silent_ends, &all_count] {
        let tones: Vec<Tone> = parts
            .iter()
            .map(|(lasting, decibels)| Tone::in_front(*lasting, *decibels))
            .collect();
        let loudness = of(&tones);

        assert!(is_near(loudness.all, -23.0, 0.1), "{loudness:?}");
    }
}

#[test]
fn nothing_under_the_quietest_that_counts_does_however_long_it_lasts() {
    let faint = of(&[Tone::in_front(2.0, -69.5)]);
    let mostly_under = of(&[Tone::in_front(20.0, -75.0), Tone::in_front(4.0, -60.0)]);

    assert!(is_near(faint.all, -69.5, 0.1), "{faint:?}");
    assert!(is_near(mostly_under.all, -60.0, 0.5), "{mostly_under:?}");
}

#[test]
fn a_room_is_as_loud_as_its_speakers_together_but_for_the_bass() {
    let mut speakers = vec![(LEFT, -28.0), (RIGHT, -28.0), (MIDDLE, -24.0), (BASS, 0.0)];
    speakers.extend(AROUND.map(|speaker| (speaker, -30.0)));

    let loudness = of(&[Tone {
        lasting: 4.0,
        speakers,
    }]);

    assert!(is_near(loudness.all, -23.0, 0.1), "{loudness:?}");
    assert!(is_near(loudness.middle, -27.0, 0.1), "{loudness:?}");
}

#[test]
fn the_range_goes_from_the_quiet_parts_to_the_loud_ones() {
    let two = |quiet, loud| [Tone::in_front(20.0, quiet), Tone::in_front(20.0, loud)];
    let far_apart = [-50.0, -35.0, -20.0, -35.0, -50.0].map(|at| Tone::in_front(20.0, at));

    let ranges = [
        of(&two(-20.0, -30.0)).range,
        of(&two(-20.0, -15.0)).range,
        of(&two(-40.0, -20.0)).range,
        of(&far_apart).range,
    ];

    for (range, expected) in ranges.into_iter().zip([10.0, 5.0, 20.0, 15.0]) {
        assert!(is_near(range, expected, 1.0), "{ranges:?}");
    }
}

#[test]
fn the_peak_is_found_between_two_samples() {
    for (hertz, late, decibels) in [
        (12_000.0, 0.125, -6.0),
        (8000.0, 1.0 / 6.0, -6.0),
        (6000.0, 0.1875, -6.0),
        (1000.0, 0.0, -1.0),
    ] {
        let alone = Tone {
            lasting: 0.2,
            speakers: vec![(AROUND[1], decibels)],
        };
        let loudness = heard(&[alone], (RATE, hertz, late));

        assert!(
            is_near(loudness.peak, decibels, 0.2),
            "{hertz} {loudness:?}"
        );
    }
}

#[test]
fn a_loud_sample_after_quiet_ones_is_the_peak() {
    let mut sound = Tone::in_front(0.1, -40.0).bytes((RATE, HERTZ, 0.0));
    sound.extend(
        [0f32, 0.0, 0.0, 0.0, 0.0, -20_000.0]
            .map(f32::to_le_bytes)
            .as_flattened(),
    );
    let mut meter = Meter::of(Box::new(AsItIs), RATE);

    meter.hear(std::iter::once(&sound[..]));

    let peak = meter.loudness().peak;
    assert!(is_near(peak, -4.29, 0.01), "{peak}");
}

#[test]
fn silence_has_no_range_and_no_peak() {
    let silent = Tone {
        lasting: 4.0,
        speakers: Vec::new(),
    };
    let nothing_yet = Meter::of(Box::new(AsItIs), RATE).loudness();

    for loudness in [of(&[silent]), nothing_yet] {
        assert_eq!((loudness.all, loudness.middle), (-70.0, -70.0));
        assert_eq!((loudness.range, loudness.peak), (0.0, f64::NEG_INFINITY));
    }
}

#[test]
fn a_track_is_as_loud_as_its_reader_plays_it() {
    let block = &include_bytes!("../dolby/decoder/six-tones.ac3")[..896];
    let stream = Stream::Dolby(crate::dolby::Stream::of(block).expect("a block of AC-3"));
    let blocks = std::iter::repeat_n(block, 40);
    let mut read = Meter::of(stream.reader(Form::Cinema), stream.rate());
    let mut meter = Meter::new(&stream);

    meter.hear(blocks.clone());
    read.hear(blocks);

    assert!(meter.loudness().middle > SILENT);
    assert_eq!(meter.loudness(), read.loudness());
}

#[test]
fn sound_is_as_loud_however_it_is_cut_in_blocks() {
    let sound = Tone::in_front(1.0, -20.0).bytes((RATE, 440.0, 0.0));
    let in_blocks_of = |moments: usize| {
        let mut meter = Meter::of(Box::new(AsItIs), RATE);
        meter.hear(sound.chunks(moments * CINEMA * size_of::<f32>()));
        meter.loudness()
    };

    let at_once = in_blocks_of(RATE as usize);

    assert_eq!(in_blocks_of(1536), at_once);
    assert_eq!(in_blocks_of(7), at_once);
}
