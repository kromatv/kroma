use crate::form::Form;
use crate::making::Making;
use crate::{aac, dolby};

/// Makes frames out of sound, cut at the same places whichever sample it begins with.
pub(crate) struct Coding {
    coder: Coder,
    form: Form,
    /// The sample the next frame begins with, and the first one that is given
    /// does. Those before it are there for what a decoder overlaps with it.
    at: i64,
    first: i64,
    /// How many samples come before the first frame.
    skip: usize,
    /// What waits to be coded. What comes next goes after it.
    pub(crate) heard: Vec<f32>,
}

enum Coder {
    Stereo(Box<aac::Encoder>),
    Cinema(Box<dolby::Encoder>),
}

impl Coder {
    fn new(Making { form, speech, .. }: Making, rate: u32) -> Self {
        match form {
            Form::Stereo => {
                let kbps = form.pace() as f32 / 1000.0;
                Self::Stereo(Box::new(aac::Encoder::new(rate, kbps)))
            }
            Form::Cinema => Self::Cinema(Box::new(dolby::Encoder::new(speech))),
        }
    }

    /// How many samples come out later than they went in.
    fn delay(&self) -> u64 {
        match self {
            Self::Stereo(_) => aac::DELAY,
            Self::Cinema(_) => dolby::DELAY,
        }
    }

    fn frame(&mut self, sound: &[f32]) -> &[u8] {
        match self {
            Self::Stereo(coder) => coder.frame(sound),
            Self::Cinema(coder) => coder.frame(sound),
        }
    }
}

impl Making {
    /// A frame in which nothing is heard, made at `rate` samples a second.
    pub fn silence(self, rate: u32) -> Vec<u8> {
        let nothing = vec![0.0; self.form.step() as usize * self.form.channels()];
        Coder::new(self, rate).frame(&nothing).to_vec()
    }
}

/// The frames made of one run of blocks, one after the other.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Frames {
    /// When the first begins, in samples.
    pub from: u64,
    /// How long each is, in bytes.
    pub sizes: Vec<u32>,
    /// All of them, one after the other.
    pub bytes: Vec<u8>,
}

impl Frames {
    /// These frames with those of `next` after them.
    pub fn and(mut self, next: Self) -> Self {
        if self.sizes.is_empty() {
            return next;
        }
        self.sizes.extend(next.sizes);
        self.bytes.extend(next.bytes);
        self
    }

    /// Leaves out those that begin at `sample` or after, each being `step` long.
    pub(crate) fn end_by(&mut self, sample: u64, step: u32) {
        let count = sample.saturating_sub(self.from).div_ceil(u64::from(step));
        self.sizes.truncate(count as usize);
        self.bytes.truncate(self.sizes.iter().sum::<u32>() as usize);
    }
}

impl Coding {
    /// `at` is the sample the sound begins on, and `opening` the one its track does.
    pub(crate) fn new((making, rate): (Making, u32), (opening, at): (u64, u64)) -> Self {
        let form = making.form;
        let step = u64::from(form.step());
        let past = at.saturating_sub(opening) % step;
        let skip = (step - past) % step;
        let coder = Coder::new(making, rate);
        let first = (at + skip) as i64;
        let before = coder.delay().next_multiple_of(step);
        let led_by = before - coder.delay();
        let silence = led_by.saturating_sub(skip) as usize * form.channels();
        Self {
            coder,
            form,
            at: first - before as i64,
            first,
            skip: skip.saturating_sub(led_by) as usize * form.channels(),
            heard: vec![0.0; silence],
        }
    }

    /// The sample the next one that is heard is.
    pub(crate) fn due(&self) -> u64 {
        let waiting = (self.heard.len() as i64 - self.skip as i64) / self.form.channels() as i64;
        (self.at + waiting + self.coder.delay() as i64).max(0) as u64
    }

    /// The frames what was heard is enough for. What is left of it waits.
    pub(crate) fn frames(&mut self) -> Frames {
        let mut frames = Frames::default();
        self.code(&mut frames);
        self.told(frames)
    }

    /// Where the frames begin, for a run of none too.
    pub(crate) fn told(&self, mut frames: Frames) -> Frames {
        if frames.sizes.is_empty() {
            frames.from = self.at.max(0) as u64;
        }
        frames
    }

    /// The frames that were still waiting for what follows them, at the end of a
    /// track.
    pub(crate) fn finish(&mut self) -> Frames {
        let mut frames = Frames::default();
        let silence =
            (self.coder.delay() as usize + self.form.step() as usize) * self.form.channels();
        self.heard.resize(self.heard.len() + silence, 0.0);
        self.code(&mut frames);
        frames
    }

    /// Adds the frames that what was heard is enough for to `frames`.
    pub(crate) fn code(&mut self, frames: &mut Frames) {
        let step = self.form.step() as usize * self.form.channels();
        let mut used = self.skip.min(self.heard.len());
        self.skip -= used;
        while let Some(sound) = self.heard.get(used..used + step) {
            let frame = self.coder.frame(sound);
            if self.at >= self.first {
                if frames.sizes.is_empty() {
                    frames.from = self.at as u64;
                }
                frames.sizes.push(frame.len() as u32);
                frames.bytes.extend_from_slice(frame);
            }
            used += step;
            self.at += i64::from(self.form.step());
        }
        self.heard.drain(..used);
    }
}
