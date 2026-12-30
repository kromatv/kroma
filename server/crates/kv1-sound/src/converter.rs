use crate::form::Form;
use crate::leveller::Leveller;
use crate::making::Making;
use crate::reader::Reader;
use crate::room::{CINEMA, STEREO};
use crate::stream::Stream;
use crate::{aac, dolby};

/// The sound of a film made into another form as it is read. Every converter of a
/// track cuts its frames at the same places, whichever block it begins with.
pub struct Converter {
    reader: Box<dyn Reader>,
    leveller: Option<Leveller>,
    coder: Coder,
    form: Form,
    /// The sample the next frame begins with, and the first one that is given
    /// does. Those before it are there for what a decoder overlaps with it.
    at: i64,
    first: i64,
    /// How many samples come before the first frame.
    skip: usize,
    heard: Vec<f32>,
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

impl Converter {
    /// `at` is the sample the first block begins on, and `opening` the one the
    /// track does.
    pub fn new(stream: &Stream, making: impl Into<Making>, (opening, at): (u64, u64)) -> Self {
        let making = making.into();
        let form = making.form;
        let step = u64::from(form.step());
        let past = at.saturating_sub(opening) % step;
        let skip = (step - past) % step;
        let coder = Coder::new(making, stream.rate());
        let first = (at + skip) as i64;
        let before = coder.delay().next_multiple_of(step);
        let led_by = before - coder.delay();
        let silence = led_by.saturating_sub(skip) as usize * form.channels();
        Self {
            reader: stream.reader(form),
            leveller: making
                .levels
                .map(|levels| Leveller::new(stream.rate(), &levels)),
            coder,
            form,
            at: first - before as i64,
            first,
            skip: skip.saturating_sub(led_by) as usize * form.channels(),
            heard: vec![0.0; silence],
        }
    }

    /// The sample the next block is expected to begin on.
    pub fn due(&self) -> u64 {
        let waiting = (self.heard.len() as i64 - self.skip as i64) / self.form.channels() as i64;
        (self.at + waiting + self.coder.delay() as i64).max(0) as u64
    }

    /// The frames that `blocks`, the next ones of the track, are enough for. What is
    /// left of them waits for the next call. A damaged block is heard as silence.
    pub fn convert<'a>(&mut self, blocks: impl Iterator<Item = &'a [u8]>) -> Frames {
        let mut frames = Frames::default();
        for block in blocks {
            let before = self.heard.len();
            self.reader.read(block, &mut self.heard);
            if let Some((leveller, sound)) =
                self.leveller.as_mut().zip(self.heard.get_mut(before..))
            {
                match self.form {
                    Form::Stereo => leveller.level::<STEREO>(sound),
                    Form::Cinema => leveller.level::<CINEMA>(sound),
                }
            }
            self.code(&mut frames);
        }
        if frames.sizes.is_empty() {
            frames.from = self.at.max(0) as u64;
        }
        frames
    }

    /// The frames that were still waiting for what follows them, at the end of a
    /// track.
    pub fn finish(&mut self) -> Frames {
        let mut frames = Frames::default();
        let silence =
            (self.coder.delay() as usize + self.form.step() as usize) * self.form.channels();
        self.heard.resize(self.heard.len() + silence, 0.0);
        self.code(&mut frames);
        frames
    }

    fn code(&mut self, frames: &mut Frames) {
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

#[cfg(test)]
mod tests;
