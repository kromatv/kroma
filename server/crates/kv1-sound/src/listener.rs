use crate::form::Form;
use crate::reader::Reader;
use crate::stream::Stream;

/// Gives a track of sound as two speakers play it, out of its samples in order.
pub struct Listener {
    reader: Box<dyn Reader>,
    heard: Vec<f32>,
    sound: Vec<i16>,
}

impl Listener {
    /// For the track `stream` was read from.
    pub fn new(stream: &Stream) -> Self {
        Self {
            reader: stream.reader(Form::Stereo),
            heard: Vec::new(),
            sound: Vec::new(),
        }
    }

    /// What `block`, the next sample of the track, sounds like: a sample for the left
    /// and one for the right, one after the other. A damaged one is silent.
    pub fn hear(&mut self, block: &[u8]) -> &[i16] {
        self.heard.clear();
        self.reader.read(block, &mut self.heard);
        self.sound.clear();
        let heard = self.heard.iter();
        self.sound
            .extend(heard.map(|sample| sample.round_ties_even() as i16));
        &self.sound
    }
}

#[cfg(test)]
mod tests;
