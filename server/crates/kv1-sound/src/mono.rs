use crate::reader::Reader;
use crate::resampler::Resampler;
use crate::room::MONO;
use crate::stream::Stream;

const LOUDEST: f32 = 32_768.0;

/// Gives a track of sound as one speaker plays it, as many samples a second as what
/// listens to it wants.
pub struct Mono {
    reader: Box<dyn Reader>,
    resampler: Resampler,
    heard: Vec<f32>,
    made: Vec<f32>,
}

impl Mono {
    /// For the track `stream` was read from, at `rate` samples a second.
    pub fn new(stream: &Stream, rate: u32) -> Self {
        Self {
            reader: stream.read_for::<MONO>(),
            resampler: Resampler::new(stream.rate(), rate),
            heard: Vec::new(),
            made: Vec::new(),
        }
    }

    /// What `block`, the next sample of the track, sounds like, without its first
    /// `early` samples. The loudest the track can hold is 1, and several of its
    /// channels together may be louder. A damaged block is silent.
    pub fn hear(&mut self, block: &[u8], early: usize) -> &[f32] {
        self.heard.clear();
        self.reader.read(block, &mut self.heard);
        self.heard.iter_mut().for_each(|sample| *sample /= LOUDEST);
        self.made.clear();
        let heard = self.heard.get(early..).unwrap_or_default();
        self.resampler.add(heard, &mut self.made);
        &self.made
    }

    /// As many samples of the track in which nothing is heard.
    pub fn pause(&mut self, samples: usize) -> &[f32] {
        self.heard.clear();
        self.heard.resize(samples, 0.0);
        self.made.clear();
        self.resampler.add(&self.heard, &mut self.made);
        &self.made
    }

    /// The last of it, once every block was heard.
    pub fn finish(&mut self) -> &[f32] {
        self.made.clear();
        self.resampler.finish(&mut self.made);
        &self.made
    }
}

#[cfg(test)]
mod tests;
