//! What makes the files of a session: this process where it reads the film
//! itself, ffmpeg anywhere else.

use std::path::PathBuf;
use std::sync::Arc;

use kv1::{Showing, Unread, Wanted};
use tokio::process::Child;
use tokio::task::spawn_blocking;
use tracing::{debug, warn};

use super::admission::Refusal;
use super::early::Early;
use super::ffmpeg::Remux;
use super::room::Places;
use super::shelf::Shelf;
use super::start::{Entry, Start, entry_before};
use super::{StreamMode, VideoMode};
use crate::indexes;

pub(super) enum Maker {
    Here(Arc<Showing>),
    Ffmpeg {
        entry: Entry,
        early: Option<Box<Early>>,
        dir: PathBuf,
    },
}

/// What a session begins with.
pub(super) struct Made {
    pub(super) start: Start,
    pub(super) child: Option<Child>,
    pub(super) shelf: Shelf,
}

impl Maker {
    pub(super) fn places(&self) -> Places {
        match self {
            Self::Here(_) => Places::Here,
            Self::Ffmpeg { .. } => Places::Ffmpeg,
        }
    }

    /// ffmpeg writing `remux` from `anchor` into `dir`.
    pub(super) async fn ffmpeg(remux: &Remux<'_>, anchor: f64, dir: PathBuf) -> Self {
        let (entry, early) = tokio::join!(
            entry_before(remux.input, anchor),
            Early::start(remux, &dir)
        );
        let early = early.map(Box::new);
        Self::Ffmpeg { entry, early, dir }
    }

    /// This process, or `None` where `remux` takes more than it knows how to do.
    pub(super) async fn here(remux: &Remux<'_>, anchor: f64) -> Option<Self> {
        let wanted = wanted(remux.mode, remux.speech)?;
        let (input, audio) = (remux.input.to_path_buf(), remux.audio as usize);
        let opened = spawn_blocking(move || {
            let film = indexes::open(&input, &[(audio, wanted)])?;
            Ok::<_, Unread>(film.from(anchor)?)
        });
        match opened.await.ok()? {
            Ok(showing) => Some(Self::Here(Arc::new(showing))),
            Err(unread) => {
                debug!(input = %remux.input.display(), %unread, "left to ffmpeg");
                None
            }
        }
    }

    pub(super) async fn begin(
        self,
        key: &str,
        remux: &mut Remux<'_>,
        anchor: f64,
    ) -> Result<Made, Refusal> {
        let (entry, early, dir) = match self {
            Self::Here(showing) => return Ok(Made::of(&showing)),
            Self::Ffmpeg { entry, early, dir } => (entry, early, dir),
        };
        remux.start_secs = entry.seek;
        let (child, dir) = match early.and_then(|early| early.from(entry.seek)) {
            Some(running) => running,
            None => (launch(key, remux, &dir).await?, dir),
        };
        Ok(Made {
            start: Start::for_anchor(anchor, entry.start),
            child: Some(child),
            shelf: Shelf::Folder(dir),
        })
    }
}

impl Made {
    fn of(showing: &Arc<Showing>) -> Self {
        Self {
            start: Start::settled(showing.start()),
            child: None,
            shelf: Shelf::of(showing),
        }
    }
}

fn wanted(mode: StreamMode, speech: Option<f64>) -> Option<Wanted> {
    match (mode.video, mode.audio) {
        (VideoMode::Copy, audio) => {
            Some(audio.making(speech).map_or(Wanted::Kept, Wanted::Made))
        }
        _ => None,
    }
}

async fn launch(
    key: &str,
    remux: &Remux<'_>,
    dir: &std::path::Path,
) -> Result<Child, Refusal> {
    super::reclaim::discard_dir(dir);
    remux.spawn_into(dir).await.map_err(|e| {
        warn!(error = %e, session = %key, "failed to start HLS remux");
        Refusal::Unavailable
    })
}
