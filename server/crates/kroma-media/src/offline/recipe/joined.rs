use std::ffi::OsString;

use super::{Inputs, Recipe, Subtitle, Video, words};
use crate::hls::LightCodec;
use crate::input;

impl Recipe {
    /// [`Self::args`] of a pass that is written its picture, made light already, on
    /// the clock of the film. It is written its sound too where `sound` says what it
    /// reads that from. The lines of the film are looked for apart from its sound:
    /// ffmpeg reads on to the next line, however far, before it takes a picture.
    pub(in crate::offline) fn joining_args(&self, sound: Option<Vec<OsString>>) -> Vec<OsString> {
        let hevc = self.light_codec() == Some(LightCodec::Hevc.name());
        let audio = sound.as_ref().map(|_| self.audio.made());
        let copied = Self {
            video: Video::Copy { hevc },
            audio: audio.unwrap_or_else(|| self.audio.clone()),
            subtitles: self.subtitles.iter().map(Subtitle::read_out).collect(),
            ..self.clone()
        };
        let film = || input::file(&self.input).to_vec();
        let has_lines = copied.subtitle_files().count() < copied.subtitles.len();
        copied.reading(Inputs {
            before: words(&["-copyts"]),
            film: sound.unwrap_or_else(film),
            lines: if has_lines { film() } else { Vec::new() },
            picture: input::written_to_it("mp4").to_vec(),
        })
    }
}

impl Subtitle {
    // The file its lines were read out to, where they were.
    fn read_out(&self) -> Self {
        match self {
            Self::Stream { webvtt, language, .. } if webvtt.is_file() => {
                Self::File { path: webvtt.clone(), language: language.clone() }
            }
            other => other.clone(),
        }
    }
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::*;
    use crate::offline::audio::{Audio, Sound};
    use crate::offline::tests::{own, recipe};

    /// What `recipe` maps, its sound read out of `sound` where that is something.
    fn mapped(recipe: &Recipe, sound: Option<Vec<OsString>>) -> Vec<String> {
        let args = recipe.joining_args(sound);
        let maps = args.windows(2).filter(|two| two[0] == "-map");
        maps.map(|two| two[1].to_string_lossy().into_owned()).collect()
    }

    fn read_from(recipe: &Recipe, input: &str) -> usize {
        let args = recipe.joining_args(None);
        args.iter().filter(|arg| *arg == input).count()
    }

    #[test]
    fn the_lines_of_a_film_are_never_read_along_with_its_sound() {
        let recipe = Recipe {
            subtitles: vec![own(3)],
            ..recipe(Path::new("film.mkv"), Video::Copy { hevc: false })
        };

        assert_eq!(mapped(&recipe, None), ["2:v:0", "0:a:0", "1:s:3?"]);
        assert_eq!(read_from(&recipe, "film.mkv"), 2);
        assert_eq!(mapped(&recipe, Some(words(&["sound"]))), ["2:v:0", "0:a:0", "1:s:3?"]);
    }

    #[test]
    fn a_sound_made_already_is_copied_from_where_it_is_read() {
        let recipe = Recipe {
            audio: Audio::Tracks(vec![(4, Sound::Stereo), (1, Sound::Copied)]),
            ..recipe(Path::new("film.mkv"), Video::Copy { hevc: false })
        };

        let args = recipe.joining_args(Some(words(&["sound"])));

        assert_eq!(mapped(&recipe, Some(Vec::new())), ["1:v:0", "0:a:0", "0:a:1"]);
        assert!(!args.iter().any(|arg| arg == "aac" || arg == "film.mkv"));
        assert!(args.iter().any(|arg| arg == "sound"));
    }

    #[test]
    fn lines_that_were_read_out_are_not_looked_for_in_the_film_again() {
        let dir = kroma_testing::temp_dir("offline-joined-lines");
        let webvtt = dir.path().join("read.vtt");
        std::fs::write(&webvtt, "WEBVTT\n").unwrap();
        let language = Some("fr".to_owned());
        let recipe = Recipe {
            subtitles: vec![Subtitle::Stream { index: 3, language, webvtt }],
            ..recipe(Path::new("film.mkv"), Video::Copy { hevc: false })
        };

        assert_eq!(mapped(&recipe, None), ["2:v:0", "0:a:0", "1:s:0"]);
        assert_eq!(read_from(&recipe, "film.mkv"), 1);
        assert_eq!(read_from(&recipe, "language=fre"), 1);
    }
}
