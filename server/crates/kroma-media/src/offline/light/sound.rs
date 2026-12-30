//! The sound of a film made light. This process makes it while the pieces of the
//! picture are joined, for several times less of the processor than ffmpeg takes.

use std::ffi::OsString;
use std::io::{self, ErrorKind, PipeReader, PipeWriter, Write};
use std::process::Command;
use std::sync::Arc;

use kv1::Whole;

use crate::ffmpeg_run::Broken;
use crate::hls::process;
use crate::offline::recipe::Recipe;
use crate::{indexes, input};

/// The sound of a film as it is wanted, for the one ffmpeg that joins it.
pub(in crate::offline) struct Sound {
    whole: Arc<Whole>,
    begins: f64,
    read: PipeReader,
    written: PipeWriter,
}

/// A [`Sound`] whose reader is known.
pub(super) struct Making {
    whole: Arc<Whole>,
    written: PipeWriter,
}

impl Sound {
    /// That of `recipe`, or None where nothing of it is to be made, or where it is
    /// left to ffmpeg.
    pub(in crate::offline) fn of(recipe: &Recipe) -> Option<Self> {
        let film = indexes::open(&recipe.input, &recipe.audio.wanted()).ok()?;
        let begins = film.beginnings().next()?;
        let whole = Whole::new(film, Vec::new(), &[]);
        let (read, written) = io::pipe().ok()?;
        (whole.makes_sound() && process::number(&read).is_some()).then_some(Self {
            whole,
            begins,
            read,
            written,
        })
    }

    /// The args that make it an input, on the clock of the film.
    pub(in crate::offline) fn input(&self) -> Option<Vec<OsString>> {
        let begins = ["-itsoffset".into(), format!("{:.6}", self.begins).into()];
        let sound = input::written_to(process::number(&self.read)?, "mp4");
        Some([&begins[..], &sound].concat())
    }

    pub(super) fn handed_to(self, joiner: &mut Command) -> Making {
        process::hand(joiner, self.read);
        Making {
            whole: self.whole,
            written: self.written,
        }
    }
}

impl Making {
    /// Makes it as fast as it is read. A reader that left has its own say on why.
    pub(super) fn make(self) -> Result<(), Broken> {
        match self.write() {
            Err(error) if error.kind() != ErrorKind::BrokenPipe => Err(error.into()),
            _ => Ok(()),
        }
    }

    fn write(mut self) -> io::Result<()> {
        let (mut parts, _) = self.whole.from(0)?;
        while let Some(part) = parts.read()? {
            self.written.write_all(&part.made())?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::offline::audio;
    use crate::offline::tests::sent;

    #[test]
    fn only_the_sound_that_is_converted_of_a_film_that_can_be_read_is_made_here() {
        let dir = kroma_testing::temp_dir("offline-light-sound");
        let film = sent::film(dir.path(), "film.mkv", &["-c:v", "libx264", "-c:a", "ac3"]);
        let [copied, converted] = [audio::Sound::Copied, audio::Sound::Stereo];

        let made = Sound::of(&sent::keeping(&film, converted)).unwrap();

        assert_eq!(made.input().unwrap()[..2], ["-itsoffset", "0.000000"]);
        assert!(Sound::of(&sent::keeping(&film, copied)).is_none());
        assert!(Sound::of(&sent::keeping(&dir.path().join("none.mkv"), converted)).is_none());
    }

    #[test]
    fn a_sound_nobody_reads_any_more_is_left_without_a_word() {
        let dir = kroma_testing::temp_dir("offline-light-sound-left");
        let film = sent::film(dir.path(), "film.mkv", &["-c:v", "libx264", "-c:a", "ac3"]);
        let sound = Sound::of(&sent::keeping(&film, audio::Sound::Stereo)).unwrap();
        let mut joiner = Command::new("true");

        let making = sound.handed_to(&mut joiner);
        joiner.status().unwrap();
        drop(joiner);

        assert_eq!(making.make(), Ok(()));
    }
}
