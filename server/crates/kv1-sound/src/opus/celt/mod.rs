//! The part of Opus made for music: how loud each band of a frame is, and the
//! shape of its lines.

mod allocation;
mod angle;
mod bands;
mod changes;
mod channels;
mod collapse;
mod costs;
mod energy;
mod piece;
mod pitch;
mod pulses;
mod shape;
mod sharing;
mod tables;
mod turning;
mod wanted;
mod waves;

use allocation::Allocation;
use bands::{Lower, Plan};
use collapse::Loudness;
use energy::Levels;
use pitch::{FURTHEST, Pitch, Pitches};
pub(super) use shape::Shape;
use tables::{BANDS, USUAL};
use turning::Spread;
use wanted::Wanted;
pub(super) use waves::RISE;
use waves::{Tail, Waves};

use super::range::Packed;

const LONGEST: usize = 960;
const SILENT: f32 = -28.0;
const LOUDEST: f32 = 32.0;
const EMPHASIS: f32 = 0.850_006_1;
/// No sound is louder than this, but for what is damaged.
const MOST: f32 = 4.0 * 32_768.0;

// How the blocks of each band are cut or put together, for each length of a
// frame: of long blocks or short ones, by the two things a frame says of it.
const CHANGES: [[[[i32; 2]; 2]; 2]; 4] = [
    [[[0, -1], [0, -1]], [[0, -1], [0, -1]]],
    [[[0, -1], [0, -2]], [[1, 0], [1, -1]]],
    [[[0, -2], [0, -3]], [[2, 0], [1, -1]]],
    [[[0, -2], [0, -3]], [[3, 0], [1, -1]]],
];

/// What a channel of sound was up to the last frame.
struct Channel {
    samples: Vec<f32>,
    tail: Tail,
    last: f32,
}

impl Channel {
    fn new() -> Self {
        Self {
            samples: vec![0.0; FURTHEST],
            tail: [0.0; 120],
            last: 0.0,
        }
    }
}

/// Reads the frames of one stream made for music, all at 48 kHz.
pub(super) struct Celt {
    channels: Vec<Channel>,
    levels: Levels,
    loudness: Loudness,
    seed: u32,
    pitches: Pitches,
    lower: Lower,
    waves: Waves,
    lines: [Vec<f32>; 2],
}

/// What a frame says before how loud its bands are.
struct Heading {
    is_silent: bool,
    pitch: Pitch,
    has_short_blocks: bool,
}

impl Heading {
    fn read(packed: &mut Packed, shape: &Shape) -> Self {
        let is_silent = match packed.told() {
            told if told >= packed.bits() => true,
            1 => packed.bit(15),
            _ => false,
        };
        if is_silent {
            packed.skip();
        }
        let pitch = Pitch::read(packed, shape);
        let may_be_short = shape.size > 0 && packed.told() + 3 <= packed.bits();
        Self {
            is_silent,
            pitch,
            has_short_blocks: may_be_short && packed.bit(3),
        }
    }
}

impl Celt {
    /// Gives `channels` channels, one or two, whatever a frame has.
    pub(super) fn new(channels: usize) -> Self {
        Self {
            channels: (0..channels).map(|_| Channel::new()).collect(),
            levels: [[0.0; BANDS]; 2],
            loudness: Loudness::new(),
            seed: 0,
            pitches: Pitches::default(),
            lower: Lower::new(),
            waves: Waves::new(),
            lines: [vec![0.0; LONGEST], vec![0.0; LONGEST]],
        }
    }

    /// Forgets the sound that was before.
    pub(super) fn forget(&mut self) {
        self.channels.fill_with(Channel::new);
        self.levels = [[0.0; BANDS]; 2];
        self.loudness = Loudness::new();
        self.seed = 0;
        self.pitches = Pitches::default();
    }

    /// Gives the end of the last frame, which goes on for 2.5 ms.
    pub(super) fn ring(&mut self, sound: &mut [Vec<f32>]) {
        let shape = Shape {
            bands: 0..0,
            size: 0,
            channels: 2,
        };
        let heading = Heading {
            is_silent: true,
            pitch: Pitch::default(),
            has_short_blocks: false,
        };
        self.lines.iter_mut().for_each(|lines| lines.fill(0.0));
        self.play(&shape, &heading, sound);
    }

    /// Reads a frame, and gives `sound` its samples for each channel, which are
    /// as loud as 32768.
    pub(super) fn read(&mut self, packed: &mut Packed, shape: &Shape, sound: &mut [Vec<f32>]) {
        if shape.channels == 1 {
            let [first, second] = &mut self.levels;
            let both = first.iter_mut().zip(second);
            both.for_each(|(first, second)| *first = first.max(*second));
        }
        let heading = Heading::read(packed, shape);
        energy::read(packed, shape, &mut self.levels);
        self.read_lines(packed, shape, &heading);
        if heading.is_silent {
            self.levels = [[SILENT; BANDS]; 2];
        }
        self.make_loud(shape, heading.is_silent);
        self.play(shape, &heading, sound);
        self.follow(shape, &heading);
        self.seed = packed.state();
    }

    fn read_lines(&mut self, packed: &mut Packed, shape: &Shape, heading: &Heading) {
        let has_short = heading.has_short_blocks;
        let changes = changes(packed, shape, has_short);
        let spread = Spread::read(packed);
        let wanted = Wanted::read(packed, shape);
        let left = 8 * packed.bits() - packed.told_eighths() - 1;
        let may_mend = has_short && shape.size >= 2 && left >= (shape.size as i32 + 2) << 3;
        let mending = if may_mend { 8 } else { 0 };
        let allocation = Allocation::read(packed, (shape, &wanted), left - mending);
        energy::refine(packed, (shape, &allocation.fine), &mut self.levels);
        let plan = Plan {
            shape,
            allocation: &allocation,
            changes,
            spread,
            blocks: if has_short { 1 << shape.size } else { 1 },
            total: 8 * packed.bits() - mending,
            keeps_turns: self.channels.len() == 2,
        };
        self.read_bands(packed, &plan, may_mend);
    }

    fn read_bands(&mut self, packed: &mut Packed, plan: &Plan, may_mend: bool) {
        let coded = (&mut *packed, &mut self.seed);
        let found = self.lower.read(coded, plan, &mut self.lines);
        let is_mended = may_mend && packed.raw(1) == 1;
        let fine = (plan.shape, &plan.allocation.fine, &plan.allocation.is_last);
        energy::finish(packed, fine, &mut self.levels);
        if is_mended {
            let bands = (plan, &found, &self.levels);
            self.loudness.mend(bands, &mut self.seed, &mut self.lines);
        }
    }

    // Makes each band as loud as it is said to be, and what is around them silent.
    fn make_loud(&mut self, shape: &Shape, is_silent: bool) {
        let bands = shape.bands.clone();
        let inside = shape.lines(bands.start).start..shape.lines(bands.end - 1).end;
        for (lines, levels) in self.lines.iter_mut().zip(&self.levels).take(shape.channels) {
            for band in bands.clone() {
                let gain = match is_silent {
                    true => 0.0,
                    false => (levels[band] + USUAL[band]).min(LOUDEST).exp2(),
                };
                let lines = &mut lines[shape.lines(band)];
                lines.iter_mut().for_each(|line| *line *= gain);
            }
            lines[..inside.start].fill(0.0);
            lines[inside.end..shape.lasting()].fill(0.0);
        }
        let [first, second] = &mut self.lines;
        if shape.channels == 2 && self.channels.len() == 1 {
            let both = first.iter_mut().zip(&*second);
            both.for_each(|(first, second)| *first = 0.5 * (*first + second));
        }
        if shape.channels == 1 {
            second.copy_from_slice(first);
        }
    }

    fn play(&mut self, shape: &Shape, heading: &Heading, sound: &mut [Vec<f32>]) {
        let lasting = shape.lasting();
        let blocks = if heading.has_short_blocks {
            1 << shape.size
        } else {
            1
        };
        for ((channel, lines), sound) in self.channels.iter_mut().zip(&self.lines).zip(sound) {
            let before = channel.samples.len() - FURTHEST;
            channel.samples.copy_within(before.., 0);
            channel.samples.resize(FURTHEST + lasting, 0.0);
            let lines = (&lines[..lasting], blocks);
            let new = &mut channel.samples[FURTHEST..];
            self.waves.play(lines, &mut channel.tail, new);
            self.pitches.strengthen(heading.pitch, &mut channel.samples);
            sound.extend(channel.samples[FURTHEST..].iter().map(|sample| {
                channel.last = (sample + EMPHASIS * channel.last).clamp(-MOST, MOST);
                channel.last
            }));
        }
        self.pitches.follow(heading.pitch, shape);
    }

    fn follow(&mut self, shape: &Shape, heading: &Heading) {
        if shape.channels == 1 {
            self.levels[1] = self.levels[0];
        }
        self.loudness.follow(&self.levels, heading.has_short_blocks);
        for channel in 0..2 {
            for band in (0..shape.bands.start).chain(shape.bands.end..BANDS) {
                self.levels[channel][band] = 0.0;
                self.loudness.forget(channel, band);
            }
        }
    }
}

fn changes(packed: &mut Packed, shape: &Shape, has_short_blocks: bool) -> [i32; BANDS] {
    let table = &CHANGES[shape.size][usize::from(has_short_blocks)];
    let mut rarity = if has_short_blocks { 2 } else { 4 };
    let may_choose = shape.size > 0 && packed.told() + rarity < packed.bits();
    let end = packed.bits() - i32::from(may_choose);
    let mut changes = [0; BANDS];
    let (mut is_other, mut is_ever_other) = (false, false);
    for band in shape.bands.clone() {
        if packed.told() + rarity <= end {
            is_other ^= packed.bit(rarity as u32);
            is_ever_other |= is_other;
        }
        changes[band] = i32::from(is_other);
        rarity = if has_short_blocks { 4 } else { 5 };
    }
    let is_worth_it = table[0][usize::from(is_ever_other)] != table[1][usize::from(is_ever_other)];
    let choice = may_choose && is_worth_it && packed.bit(1);
    changes.map(|change| table[usize::from(choice)][change as usize])
}
