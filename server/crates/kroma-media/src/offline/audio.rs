use kv1::{Form, Wanted};

/// What becomes of a track of sound.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Sound {
    /// Copied as it is.
    Copied,
    /// Re-encoded to stereo AAC.
    Stereo,
}

/// The sound a download keeps.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Audio {
    /// These tracks of the source, by their audio-relative index.
    Tracks(Vec<(u32, Sound)>),
    /// The first track of a source nobody probed, where it has any.
    First(Sound),
}

impl Audio {
    /// The `-map` and `-c:a` arguments that choose and convert it.
    pub(super) fn args(&self) -> Vec<String> {
        match self {
            // The map stays optional so a video-only file still downloads.
            Self::First(sound) => [vec!["-map".into(), "0:a:0?".into()], sound.args(":a")].concat(),
            // NOT optional (`0:a:N?`): the codec options are numbered by OUTPUT
            // position, so a map matching nothing shifts every later track and lands
            // `copy` on one meant to be transcoded. Fail loudly instead.
            Self::Tracks(tracks) => {
                let tracks = tracks.iter().enumerate();
                let each = tracks.flat_map(|(out, (index, sound))| {
                    [vec!["-map".into(), format!("0:a:{index}")], sound.args(&format!(":a:{out}"))]
                });
                each.flatten().collect()
            }
        }
    }

    /// The same tracks out of what holds nothing but them, as they are wanted.
    pub(super) fn made(&self) -> Self {
        match self {
            Self::First(_) => Self::First(Sound::Copied),
            Self::Tracks(tracks) => {
                Self::Tracks((0..).zip(tracks).map(|(nth, _)| (nth, Sound::Copied)).collect())
            }
        }
    }

    /// How many tracks that makes.
    pub(super) fn count(&self) -> u64 {
        match self {
            Self::First(_) => 1,
            Self::Tracks(tracks) => tracks.len() as u64,
        }
    }

    /// The tracks as they are asked of a film read here.
    pub(super) fn wanted(&self) -> Vec<(usize, Wanted)> {
        match self {
            Self::First(sound) => vec![(0, sound.wanted())],
            Self::Tracks(tracks) => {
                let tracks = tracks.iter();
                tracks.map(|(index, sound)| (*index as usize, sound.wanted())).collect()
            }
        }
    }
}

impl Sound {
    fn args(self, spec: &str) -> Vec<String> {
        match self {
            Self::Copied => vec![format!("-c{spec}"), "copy".into()],
            Self::Stereo => crate::aac::stereo(spec),
        }
    }

    fn wanted(self) -> Wanted {
        match self {
            Self::Copied => Wanted::Kept,
            Self::Stereo => Form::Stereo.into(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_track_is_mapped_with_a_codec_of_its_own() {
        let audio = Audio::Tracks(vec![(0, Sound::Copied), (3, Sound::Stereo), (5, Sound::Copied)]);

        assert_eq!(
            audio.args(),
            [
                "-map", "0:a:0", "-c:a:0", "copy", "-map", "0:a:3", "-c:a:1", "aac",
                "-aac_coder:a:1", "fast", "-ac:a:1", "2", "-b:a:1", "192k", "-map", "0:a:5",
                "-c:a:2", "copy",
            ]
        );
        assert_eq!(audio.wanted(), [(0, Wanted::Kept), (3, Form::Stereo.into()), (5, Wanted::Kept)]);
    }

    #[test]
    fn a_source_nobody_probed_may_have_no_sound() {
        let copied = Audio::First(Sound::Copied);
        let made = Audio::First(Sound::Stereo);

        assert_eq!(copied.args(), ["-map", "0:a:0?", "-c:a", "copy"]);
        assert_eq!(made.args()[..4], ["-map", "0:a:0?", "-c:a", "aac"]);
        assert_eq!(made.wanted(), [(0, Form::Stereo.into())]);
        assert_eq!(made.made(), copied);
    }
}
