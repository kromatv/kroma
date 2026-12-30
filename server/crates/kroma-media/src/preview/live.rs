use std::io;

use kroma_module_wire::AudioStream;
use kv1::{Passages, Showing, Unread, Wanted};

use super::moments::evenly;
use super::{Film, FEWEST_SCENES};
use crate::hls::AudioMode;
use crate::indexes;

const LASTS: f64 = 10.0;
const INIT: &str = "init.mp4";
const PIECE: &str = ".m4s";

/// The sound of the film a preview is heard in, with the loudness of its speech where
/// that is known, in LUFS.
#[derive(Clone, Copy)]
pub struct Heard<'a> {
    pub track: &'a AudioStream,
    pub speech: Option<f64>,
}

/// A preview read from the film while someone watches it, with nothing written
/// anywhere: about as heavy as so many seconds of the film, and there at once.
pub struct Live(Passages);

impl Live {
    /// Opens `film` for a preview of its scenes round `moments`, asked for once the
    /// film turns out to be one that can be read this way. Without any, they are spread
    /// over the film.
    pub fn of(
        film: &Film,
        heard: Option<Heard>,
        moments: impl FnOnce() -> Option<Vec<f64>>,
    ) -> Result<Self, Unread> {
        let sounds: Vec<(usize, Wanted)> = heard.iter().map(Heard::wanted).collect();
        let opened = indexes::open(&film.input, &sounds)?;
        let moments = moments().unwrap_or_else(|| evenly(film.duration));
        let passages = opened.passages(moments, LASTS)?;
        if passages.count() < FEWEST_SCENES {
            return Err(Unread::Unknown("a film with too few places to begin at"));
        }
        Ok(Self(passages))
    }

    /// The playlist of all its files, `address` giving the one of each name.
    pub fn playlist(&self, address: impl Fn(&str) -> String) -> String {
        let pieces = |index| address(&format!("{index}{PIECE}"));
        let playlist = Showing::playlist(&address(INIT), self.0.lasting(), pieces);
        playlist + "#EXT-X-ENDLIST\n"
    }

    /// The file `name` of its playlist, read from the film now, or `None` for one it
    /// does not list.
    pub fn file(&self, name: &str) -> io::Result<Option<Vec<u8>>> {
        if name == INIT {
            return Ok(Some(self.0.init()));
        }
        let index = name.strip_suffix(PIECE).and_then(|index| index.parse().ok());
        index.map_or(Ok(None), |index| self.0.piece(index))
    }
}

impl Heard<'_> {
    fn wanted(&self) -> (usize, Wanted) {
        let mode = match self.track.codec.as_str() {
            "aac" => AudioMode::Copy,
            _ => AudioMode::AacStandard,
        };
        let making = mode.making(self.speech);
        (self.track.index as usize, making.map_or(Wanted::Kept, Wanted::Made))
    }
}
