use super::celt::{Celt, RISE, Shape};
use super::packet::{Mode, Packet};
use super::range::Packed;
use super::speech::{Asked, Speech};

/// How many samples two kinds of sound go over into each other.
const FADE: usize = 120;

/// Reads one stream of a track, of one channel or two.
pub(crate) struct Substream {
    speech: Speech,
    music: Celt,
    last: Option<Mode>,
    /// Whether the music goes on from the last frame, which had speech.
    goes_on: bool,
    pub(crate) state: u32,
    /// The last sample of speech of each channel.
    spoken: Vec<f32>,
    joint: Vec<Vec<f32>>,
    other: Vec<Vec<f32>>,
}

/// A short piece of music in a frame of speech, where it meets music.
struct Joint<'a> {
    bytes: &'a [u8],
    /// Whether the music is before the speech.
    is_before: bool,
}

impl<'a> Joint<'a> {
    fn read(packed: &mut Packed, frame: &'a [u8], mode: Mode) -> Option<Self> {
        if !Self::is_there(packed, mode) {
            return None;
        }
        let is_before = packed.bit(1);
        let size = match mode {
            Mode::Both => packed.below(256) as usize + 2,
            _ => frame.len() - (packed.told() as usize).div_ceil(8),
        };
        let start = frame.len().checked_sub(size)?;
        packed.ends_after(start);
        (packed.told() <= packed.bits()).then_some(Self {
            bytes: &frame[start..],
            is_before,
        })
    }

    fn is_there(packed: &mut Packed, mode: Mode) -> bool {
        let has_room = |least: i32| packed.told() + least <= packed.bits();
        match mode {
            Mode::Music => false,
            Mode::Both => has_room(37) && packed.bit(12),
            Mode::Speech => has_room(17),
        }
    }
}

impl Substream {
    /// Gives `channels` channels, one or two, whatever a packet has.
    pub(crate) fn new(channels: usize) -> Self {
        Self {
            speech: Speech::new(),
            music: Celt::new(channels),
            last: None,
            goes_on: false,
            state: 0,
            spoken: vec![0.0; channels],
            joint: vec![Vec::new(); channels],
            other: vec![Vec::new(); channels],
        }
    }

    /// Gives each channel of `sound` its samples, which are as loud as 32768.
    pub(crate) fn read(&mut self, packet: &Packet, sound: &mut [Vec<f32>]) {
        for frame in &packet.frames {
            let from = sound[0].len();
            if frame.len() > 1 {
                self.read_frame(packet, frame, sound);
            } else {
                self.lose(sound);
            }
            let end = from + packet.each as usize;
            sound.iter_mut().for_each(|sound| sound.resize(end, 0.0));
        }
    }

    // A frame that is not there is silent, but for the end of the last one.
    fn lose(&mut self, sound: &mut [Vec<f32>]) {
        let from = sound[0].len();
        self.speech.lose();
        self.music.ring(sound);
        self.leave_speech((sound, from));
        self.state = 0;
    }

    fn read_frame(&mut self, packet: &Packet, frame: &[u8], sound: &mut [Vec<f32>]) {
        let from = sound[0].len();
        let mut packed = Packed::new(frame);
        if packet.mode != Mode::Music {
            self.read_speech(&mut packed, packet, sound);
        }
        let joint = Joint::read(&mut packed, frame, packet.mode);
        let is_after = |joint: &&Joint| joint.is_before;
        let state = match joint.as_ref().filter(is_after) {
            Some(joint) => self.read_joint(packet, joint.bytes),
            None => 0,
        };
        if packet.mode == Mode::Music {
            self.leave_speech((sound, from));
        }
        self.leave_music(packet.mode, joint.as_ref(), (sound, from));
        self.read_music(&mut packed, packet, (sound, from));
        self.state = if packed.bits() > 8 { packed.state() } else { 0 } ^ state;
        if let Some(joint) = &joint {
            self.join(packet, joint, (sound, from));
        }
        self.last = Some(packet.mode);
        self.goes_on = joint.is_some_and(|joint| !joint.is_before);
    }

    fn read_speech(&mut self, packed: &mut Packed, packet: &Packet, sound: &mut [Vec<f32>]) {
        if self.last == Some(Mode::Music) {
            self.speech = Speech::new();
        }
        let asked = Asked {
            channels: packet.channels,
            rate: [8, 12, 16, 16, 16][packet.height],
            parts: packet.each as usize / 240,
        };
        self.speech.read(packed, asked, sound);
        for (spoken, sound) in self.spoken.iter_mut().zip(sound) {
            *spoken = sound.last().copied().unwrap_or(0.0);
        }
    }

    // A joint lasts 5 ms.
    fn read_joint(&mut self, packet: &Packet, bytes: &[u8]) -> u32 {
        let shape = Shape {
            bands: 0..packet.bands().end,
            size: 1,
            channels: packet.channels,
        };
        let mut packed = Packed::new(bytes);
        self.joint.iter_mut().for_each(Vec::clear);
        self.music.read(&mut packed, &shape, &mut self.joint);
        packed.state()
    }

    fn join(&mut self, packet: &Packet, joint: &Joint, (sound, from): (&mut [Vec<f32>], usize)) {
        if joint.is_before {
            return fade_in(&self.joint, sound, from);
        }
        self.music.forget();
        self.state ^= self.read_joint(packet, joint.bytes);
        fade_out(&self.joint, sound);
        self.spoken.fill(0.0);
    }

    // Speech that ends in the middle of a wave is let down to nothing.
    fn leave_speech(&mut self, sound: (&mut [Vec<f32>], usize)) {
        for (down, spoken) in self.other.iter_mut().zip(&mut self.spoken) {
            down.clear();
            down.extend((0..FADE).map(|at| faded(at, [*spoken, 0.0])));
            *spoken = 0.0;
        }
        add(&self.other, sound);
    }

    // The end of music that does not go on is heard in the frame after it.
    fn leave_music(&mut self, mode: Mode, joint: Option<&Joint>, sound: (&mut [Vec<f32>], usize)) {
        let is_joined = joint.is_some_and(|joint| joint.is_before);
        if self.is_left(mode, is_joined) {
            self.other.iter_mut().for_each(Vec::clear);
            self.music.ring(&mut self.other);
            add(&self.other, sound);
        }
    }

    fn is_left(&self, mode: Mode, is_joined: bool) -> bool {
        match (self.last, mode) {
            (None | Some(Mode::Speech), _) => false,
            (Some(Mode::Music), _) => mode != Mode::Music && !is_joined,
            (Some(Mode::Both), Mode::Speech) => !(is_joined && self.goes_on),
            (Some(Mode::Both), _) => mode == Mode::Music && !self.goes_on,
        }
    }

    fn read_music(
        &mut self,
        packed: &mut Packed,
        packet: &Packet,
        sound: (&mut [Vec<f32>], usize),
    ) {
        if packet.mode == Mode::Speech {
            return;
        }
        if self.last.is_some_and(|last| last != packet.mode) && !self.goes_on {
            self.music.forget();
        }
        let shape = Shape {
            bands: packet.bands(),
            size: (packet.each / 120).ilog2() as usize,
            channels: packet.channels,
        };
        self.other.iter_mut().for_each(Vec::clear);
        self.music.read(packed, &shape, &mut self.other);
        add(&self.other, sound);
    }
}

fn add(more: &[Vec<f32>], (sound, from): (&mut [Vec<f32>], usize)) {
    for (sound, more) in sound.iter_mut().zip(more) {
        let (both, after) = more.split_at((sound.len() - from).min(more.len()));
        let samples = sound[from..].iter_mut().zip(both);
        samples.for_each(|(sample, more)| *sample += more);
        sound.extend_from_slice(after);
    }
}

// The first half of a joint takes the place of the sound, the second goes over
// into it.
fn fade_in(joint: &[Vec<f32>], sound: &mut [Vec<f32>], from: usize) {
    for (joint, sound) in joint.iter().zip(sound) {
        let (first, second) = joint.split_at(FADE);
        sound[from..from + FADE].copy_from_slice(first);
        for (at, sample) in sound[from + FADE..].iter_mut().take(FADE).enumerate() {
            *sample = faded(at, [second[at], *sample]);
        }
    }
}

fn fade_out(joint: &[Vec<f32>], sound: &mut [Vec<f32>]) {
    for (joint, sound) in joint.iter().zip(sound) {
        let from = sound.len() - FADE;
        for (at, sample) in sound[from..].iter_mut().enumerate() {
            *sample = faded(at, [*sample, joint[FADE + at]]);
        }
    }
}

fn faded(at: usize, [before, after]: [f32; 2]) -> f32 {
    let part = RISE[at] * RISE[at];
    before * (1.0 - part) + after * part
}

#[cfg(test)]
mod tests;
