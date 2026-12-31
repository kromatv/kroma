use std::f32::consts::TAU;

use super::*;
use crate::aac;
use crate::form::Form;

const RATE: u64 = 48_000;
const STEP: u64 = 1024;
const LOUD: f32 = 8000.0;
const LOW: f32 = 400.0;
const HIGH: f32 = 1000.0;

fn stream() -> Stream {
    let told = Form::Stereo.config(RATE as u32);
    Stream::Aac(aac::Stream::of(&told).expect("a stream"))
}

fn samples(seconds: f32) -> u64 {
    (seconds * RATE as f32) as u64
}

/// `seconds` of a tone, in frames.
fn tone(frequency: f32, seconds: f32) -> Vec<Vec<u8>> {
    let mut coding = Coding::new((Form::Stereo.into(), RATE as u32), (0, 0));
    coding.heard.extend(
        (0..samples(seconds))
            .flat_map(|at| [LOUD * (at as f32 * frequency * TAU / RATE as f32).sin(); 2]),
    );
    blocks(&coding.frames().and(coding.finish()))
}

fn blocks(frames: &Frames) -> Vec<Vec<u8>> {
    let mut bytes = &frames.bytes[..];
    let sizes = frames.sizes.iter();
    sizes
        .map(|size| bytes.split_off(..*size as usize).expect("a frame").to_vec())
        .collect()
}

fn slices(blocks: &[Vec<u8>]) -> impl Iterator<Item = &[u8]> {
    blocks.iter().map(Vec::as_slice)
}

fn passage(heard: Range<f32>, is_last: bool) -> Passage {
    Passage {
        heard: samples(heard.start)..samples(heard.end),
        is_last,
    }
}

fn blended(blend: &mut Blend, passage: &Passage, blocks: &[Vec<u8>]) -> Frames {
    let at = passage.heard.start as i64;
    blend.hear(passage, (at, slices(blocks))).and(blend.end())
}

/// What is heard of frames, and when.
struct Heard {
    from: u64,
    left: Vec<f32>,
}

impl Heard {
    fn of(frames: &Frames) -> Self {
        let mut hearing = Hearing::new(&stream(), Form::Stereo.into());
        let mut sound = Vec::new();
        blocks(frames)
            .iter()
            .for_each(|block| hearing.hear(block, &mut sound));
        Self {
            from: frames.from,
            left: sound.into_iter().step_by(2).collect(),
        }
    }

    /// How loud a tone is around a moment, where one is as loud as it was.
    fn loud(&self, frequency: f32, seconds: f32) -> f32 {
        let [sine, cosine] = self.waves((frequency, seconds), 0);
        f32::hypot(sine, cosine)
    }

    /// How much of a tone around a moment is of one that began at a sample.
    fn begun(&self, tone: (f32, f32), at: i64) -> f32 {
        self.waves(tone, at)[0]
    }

    fn waves(&self, (frequency, seconds): (f32, f32), begun: i64) -> [f32; 2] {
        const AROUND: usize = 960;
        let first = (samples(seconds) - self.from) as usize - AROUND / 2;
        let since = first as i64 + self.from as i64 - begun;
        let turns = |at: usize| (since + at as i64) as f32 * frequency * TAU / RATE as f32;
        let sound = self.left[first..first + AROUND].iter().enumerate();
        let (sine, cosine) = sound.fold((0.0, 0.0), |(sine, cosine), (at, sample)| {
            (
                sine + sample * turns(at).sin(),
                cosine + sample * turns(at).cos(),
            )
        });
        [sine, cosine].map(|wave| wave * 2.0 / AROUND as f32 / LOUD)
    }
}

fn is_near(loud: f32, expected: f32) -> bool {
    (loud - expected).abs() < 0.06
}

#[test]
fn a_passage_comes_in_softly_and_the_last_one_goes_out() {
    let mut blend = Blend::new(&stream(), Form::Stereo, samples(1.0));

    let frames = blended(&mut blend, &passage(1.0..4.0, true), &tone(LOW, 3.5));

    let heard = Heard::of(&frames);
    let loud = [1.125, 2.0, 2.9, 3.5].map(|at| heard.loud(LOW, at));
    let half_way = 0.5f32.sqrt();
    assert!(
        loud.into_iter()
            .zip([half_way, 1.0, 1.0, half_way])
            .all(|(loud, by)| is_near(loud, by)),
        "{loud:?}"
    );
    assert!(heard.loud(LOW, 3.98) < 0.06);
    assert_eq!(
        frames.sizes.len() as u64,
        (samples(4.0) - frames.from).div_ceil(STEP)
    );
}

#[test]
fn a_passage_goes_on_under_the_beginning_of_the_next() {
    let mut blend = Blend::new(&stream(), Form::Stereo, 0);

    let first = blended(&mut blend, &passage(0.0..2.0, false), &tone(LOW, 3.0));
    let second = blended(&mut blend, &passage(2.0..4.0, true), &tone(HIGH, 2.0));

    let heard = Heard::of(&first.and(second));
    let both = |at| [heard.loud(LOW, at), heard.loud(HIGH, at)];
    let quarter = |way: f32| (way * FRAC_PI_2).sin();
    let [low, high] = both(2.1);
    assert!(
        is_near(low, quarter(6.0 / 7.0)) && is_near(high, quarter(0.4)),
        "{low} {high}"
    );
    let [low, high] = both(2.35);
    assert!(
        is_near(low, quarter(0.5)) && is_near(high, 1.0),
        "{low} {high}"
    );
    assert!(both(1.9)[0] > 0.97);
    assert!(both(2.8)[0] < 0.01);
}

#[test]
fn a_passage_read_a_piece_at_a_time_makes_frames_that_follow_each_other() {
    let sound = tone(LOW, 2.0);
    let heard = passage(0.0..2.0, true);
    let mut whole = Blend::new(&stream(), Form::Stereo, 0);
    let mut pieces = Blend::new(&stream(), Form::Stereo, 0);

    let first = pieces.hear(&heard, (0, slices(&sound[..30])));
    let second = pieces.hear(&heard, (30 * STEP as i64, slices(&sound[30..])));
    let end = pieces.end();

    assert_eq!(second.from, first.from + first.sizes.len() as u64 * STEP);
    assert_eq!(
        first.and(second).and(end),
        blended(&mut whole, &heard, &sound)
    );
}

#[test]
fn a_piece_asked_for_alone_sounds_as_it_does_after_those_before() {
    let sound = tone(LOW, 3.0);
    let heard = passage(0.5..3.0, true);
    let whole = Heard::of(&blended(
        &mut Blend::new(&stream(), Form::Stereo, samples(0.5)),
        &heard,
        &sound,
    ));
    let mut alone = Blend::new(&stream(), Form::Stereo, samples(1.5));

    let read_from = samples(0.5) + 40 * STEP;
    let frames = alone
        .hear(&heard, (read_from as i64, slices(&sound[40..])))
        .and(alone.end());

    let alone = Heard::of(&frames);
    assert!((frames.from - samples(1.5)) < STEP);
    for at in [1.6, 1.9, 2.5, 2.8] {
        assert!(is_near(alone.loud(LOW, at), whole.loud(LOW, at)), "{at}");
    }
}

#[test]
fn nothing_is_heard_where_a_passage_has_no_sound() {
    let mut blend = Blend::new(&stream(), Form::Stereo, 0);
    let heard = passage(0.0..3.0, true);

    let late = samples(1.0) as i64;
    let frames = blend
        .hear(&heard, (late, slices(&tone(LOW, 0.5))))
        .and(blend.end());

    let sound = Heard::of(&frames);
    let loud = [0.5, 1.25, 1.8].map(|at| sound.loud(LOW, at));
    assert!(
        loud[0] < 0.001 && loud[1] > 0.97 && loud[2] < 0.001,
        "{loud:?}"
    );
    assert_eq!(frames.sizes.len() as u64, samples(3.0).div_ceil(STEP));
}

#[test]
fn sound_that_stops_for_a_while_goes_on_when_it_does_in_the_film() {
    let mut blend = Blend::new(&stream(), Form::Stereo, 0);
    let heard = passage(0.0..4.0, true);
    let sound = tone(LOW, 1.0);

    let first = blend.hear(&heard, (0, slices(&sound)));
    let silent = blend.hear(&heard, (samples(2.0) as i64, slices(&[])));
    let late = blend.hear(&heard, (samples(2.5) as i64, slices(&sound)));
    let count = silent.sizes.len() as u64;
    let frames = first.and(silent).and(late).and(blend.end());

    let sound = Heard::of(&frames);
    let loud = [0.5, 1.25, 2.4, 2.75, 3.75].map(|at| sound.loud(LOW, at) > 0.5);
    assert_eq!(loud, [true, false, false, true, false]);
    assert!((samples(0.9)..samples(1.1)).contains(&(count * STEP)));
    assert_eq!(frames.sizes.len() as u64, samples(4.0).div_ceil(STEP));
}

#[test]
fn a_passage_is_heard_when_it_is_in_the_film_wherever_what_is_read_begins() {
    const OFF: i64 = 1030;
    let mut blend = Blend::new(&stream(), Form::Stereo, 0);
    let [first, second] = [passage(0.0..2.0, false), passage(2.0..4.0, true)];
    let late = samples(2.0) as i64 + OFF;

    let frames = blend.hear(&first, (-OFF, slices(&tone(LOW, 3.0))));
    let frames = frames.and(blend.end());
    let frames = frames.and(blend.hear(&second, (late, slices(&tone(HIGH, 2.0)))));
    let sound = Heard::of(&frames.and(blend.end()));

    assert!(sound.begun((LOW, 1.0), -OFF) > 0.95);
    assert!(sound.begun((HIGH, 3.0), late) > 0.95);
}

#[test]
fn sound_that_stops_before_the_passage_begins_is_heard_when_it_goes_on() {
    let mut blend = Blend::new(&stream(), Form::Stereo, 0);
    let heard = passage(0.0..2.0, true);
    let sound = tone(LOW, 1.0);

    let frames = blend.hear(&heard, (-3030, slices(&sound[..1])));
    let frames = frames.and(blend.hear(&heard, (1030, slices(&sound))));
    let sound = Heard::of(&frames.and(blend.end()));

    assert!(sound.begun((LOW, 0.6), 1030) > 0.95);
}

#[test]
fn a_clock_that_jumps_by_hours_leaves_a_passage_as_long_as_it_is() {
    const A_DAY: i64 = 24 * 3600 * RATE as i64;
    let tone = tone(LOW, 1.0);
    let mut blend = Blend::new(&stream(), Form::Stereo, 0);

    let made = blend.hear(&passage(0.0..2.0, true), (A_DAY, slices(&tone)));
    let made = made.and(blend.end());

    assert_eq!(made.sizes.len() as u64, samples(2.0).div_ceil(STEP));
    assert_eq!(Heard::of(&made).loud(LOW, 1.0), 0.0);
}

#[test]
fn a_clock_that_is_a_little_uneven_leaves_no_hole() {
    let sound = tone(LOW, 2.0);
    let heard = passage(0.0..2.0, true);
    let read = |uneven: i64| {
        let mut blend = Blend::new(&stream(), Form::Stereo, 0);
        let first = blend.hear(&heard, (0, slices(&sound[..30])));
        let second = blend.hear(&heard, (30 * STEP as i64 + uneven, slices(&sound[30..])));
        first.and(second).and(blend.end())
    };

    let even = read(0);

    assert!(read(-40) == even);
    assert!(read(40) == even);
}

#[test]
fn a_cut_in_sound_that_goes_on_is_not_heard_as_a_step() {
    let mut blend = Blend::new(&stream(), Form::Stereo, 0);
    let first = blended(&mut blend, &passage(0.0..1.0, false), &tone(LOW, 2.0));
    let second = blended(&mut blend, &passage(1.0..3.0, true), &tone(HIGH, 2.0));

    let heard = Heard::of(&first.and(second)).left;

    let steps = heard.windows(2).map(|two| (two[1] - two[0]).abs());
    let steepest = (LOW + HIGH) * TAU / RATE as f32 * LOUD;
    assert!(steps.fold(0.0, f32::max) < steepest);
}
