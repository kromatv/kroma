use crate::form::Form;
use crate::leveller::Leveller;
use crate::making::Making;
use crate::reader::Reader;
use crate::room::{CINEMA, STEREO};
use crate::stream::Stream;

/// Reads the blocks of a track for the speakers of a form, as loud as they are to be.
pub(crate) struct Hearing {
    reader: Box<dyn Reader>,
    leveller: Option<Leveller>,
    form: Form,
}

impl Hearing {
    pub(crate) fn new(stream: &Stream, making: Making) -> Self {
        let levels = making.levels;
        Self {
            reader: stream.reader(making.form),
            leveller: levels.map(|levels| Leveller::new(stream.rate(), &levels)),
            form: making.form,
        }
    }

    /// Adds what `block`, the next one of the track, sounds like to `sound`. A damaged
    /// one is heard as silence.
    pub(crate) fn hear(&mut self, block: &[u8], sound: &mut Vec<f32>) {
        let before = sound.len();
        self.reader.read(block, sound);
        if let Some((leveller, sound)) = self.leveller.as_mut().zip(sound.get_mut(before..)) {
            match self.form {
                Form::Stereo => leveller.level::<STEREO>(sound),
                Form::Cinema | Form::Room => leveller.level::<CINEMA>(sound),
            }
        }
    }
}
