//! The preview clips on disk: one picture per title and format and one sound per
//! language it is heard in, kept until the title goes or its film is replaced.

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::time::Duration;

use kroma_media::ffmpeg_run::Broken;
use kroma_media::preview::{self, Cut, Desk, Film, Format, Heard, Live, Scene, Sheet};
use kroma_media::storyboard::Plan;
use tempfile::TempDir;
use tracing::debug;

use crate::model::{AudioAnalysis, MediaItem};

mod voices;

use voices::{chosen, tracks, voices};

const MADE_FROM: &str = "from";
const READY: &str = "ready";

pub struct Previews {
    dir: PathBuf,
}

/// One title's clips under way: what was done before someone needed the server
/// is still there when the work goes on.
pub struct Making<'a> {
    previews: &'a Previews,
    item: &'a MediaItem,
    film: Film,
    sheet: PathBuf,
    scratch: TempDir,
}

impl Previews {
    pub fn new(data_dir: &Path) -> Self {
        Self {
            dir: data_dir.join("previews"),
        }
    }

    /// The picture of `item_id`'s clip for a player that asks for `wanted`: the
    /// H.264 one when there is no other, whether it is written yet or not.
    pub fn file(&self, item_id: &str, wanted: Format) -> PathBuf {
        let asked = self.clip(item_id, wanted);
        if asked.exists() {
            return asked;
        }
        self.clip(item_id, Format::H264)
    }

    /// What `item`'s clip sounds like to a viewer who prefers `language`: the
    /// film's default track when it does not speak it.
    pub fn sound(&self, item: &MediaItem, language: Option<&str>) -> Option<PathBuf> {
        let voices = voices(item);
        let voice = chosen(&voices, language)?;
        Some(self.path(&item.id, &sound(&voice.name())))
    }

    /// Whether `item_id`'s clips were made from the film `signature` names.
    pub fn is_made_from(&self, item_id: &str, signature: &str) -> bool {
        std::fs::read_to_string(self.path(item_id, MADE_FROM)).is_ok_and(|made| made == signature)
    }

    /// Sets the work on `item`'s clips up, `sheet` being its scrub-bar pictures.
    pub fn making<'a>(
        &'a self,
        item: &'a MediaItem,
        sheet: PathBuf,
    ) -> std::io::Result<Making<'a>> {
        std::fs::create_dir_all(&self.dir)?;
        let scratch = tempfile::Builder::new()
            .prefix(".making-")
            .tempdir_in(&self.dir)?;
        std::fs::create_dir(scratch.path().join(READY))?;
        Ok(Making {
            previews: self,
            item,
            film: film(item).ok_or(std::io::ErrorKind::NotFound)?,
            sheet,
            scratch,
        })
    }

    /// Deletes the clips of every title but `kept`, and what a stopped server
    /// left unfinished.
    pub fn keep_only(&self, kept: &HashSet<&str>) {
        let Ok(entries) = std::fs::read_dir(&self.dir) else {
            return;
        };
        for path in entries.filter_map(Result::ok).map(|entry| entry.path()) {
            let title = path
                .file_name()
                .and_then(|name| name.to_str()?.split('.').next());
            if title.is_some_and(|title| kept.contains(title)) {
                continue;
            }
            let _ = std::fs::remove_file(&path).or_else(|_| std::fs::remove_dir_all(&path));
        }
    }

    pub fn invalidate(&self, item_id: &str) {
        let _ = std::fs::remove_file(self.path(item_id, MADE_FROM));
    }

    fn clip(&self, item_id: &str, format: Format) -> PathBuf {
        self.path(item_id, &clip(format))
    }

    fn path(&self, item_id: &str, kind: &str) -> PathBuf {
        self.dir.join(format!("{item_id}.{kind}"))
    }
}

impl Making<'_> {
    pub fn pick(&self, stop: &dyn Fn() -> bool) -> Result<Vec<Scene>, Broken> {
        preview::pick(&self.sheet(), &self.desk(stop))
    }

    /// The seconds of the film its scenes are looked for around.
    pub fn moments(&self, stop: &dyn Fn() -> bool) -> Result<Vec<f64>, Broken> {
        preview::moments(&self.sheet(), &self.desk(stop))
    }

    pub fn write(&self, cut: Cut, stop: &dyn Fn() -> bool) -> Result<(), Broken> {
        preview::write(cut, &self.desk(stop), &self.ready(&clip(cut.format)))
    }

    /// Writes what is heard under `scenes`, once for each language of the film.
    pub fn write_sounds(&self, scenes: &[Scene], stop: &dyn Fn() -> bool) -> Result<(), Broken> {
        let voices = voices(self.item);
        let tracks: Vec<u32> = voices.iter().map(|voice| voice.track).collect();
        for (track, file) in preview::sounds(scenes, &tracks, &self.desk(stop))? {
            for voice in voices.iter().filter(|voice| voice.track == track) {
                std::fs::rename(&file, self.ready(&sound(&voice.name())))?;
            }
        }
        Ok(())
    }

    /// Puts the clips in place once every one of them is written, and says what they
    /// were made from. Those they replace play until then, so nobody is sent the
    /// picture of one clip with the sound of another.
    pub fn finish(self, signature: &str) -> std::io::Result<()> {
        let (previews, id) = (self.previews, &self.item.id);
        for made in std::fs::read_dir(self.ready(""))? {
            let made = made?;
            let kind = made.file_name();
            std::fs::rename(made.path(), previews.path(id, &kind.to_string_lossy()))?;
        }
        std::fs::write(previews.path(id, MADE_FROM), signature)
    }

    fn sheet(&self) -> Sheet<'_> {
        Sheet {
            image: &self.sheet,
            plan: Plan::for_duration(self.film.duration.as_secs_f64()),
        }
    }

    fn ready(&self, kind: &str) -> PathBuf {
        self.scratch.path().join(READY).join(kind)
    }

    fn desk<'a>(&'a self, stop: &'a dyn Fn() -> bool) -> Desk<'a> {
        Desk {
            film: &self.film,
            scratch: self.scratch.path(),
            stop,
        }
    }
}

fn clip(format: Format) -> String {
    format!("{}.mp4", format.name)
}

fn sound(language: &str) -> String {
    format!("{language}.m4a")
}

/// Whether a clip can be made of `item`, which needs a film long enough and
/// colours that can be read.
pub fn can_be_made(item: &MediaItem) -> bool {
    film(item).is_some_and(|film| film.can_be_previewed())
}

/// The track of sound a viewer who prefers `language` hears `item`'s clip in.
pub fn heard_in(item: &MediaItem, language: Option<&str>) -> Option<u32> {
    chosen(&voices(item), language).map(|voice| voice.track)
}

/// `item`'s clip read from its film as it plays, heard in `track`, or `None` for a film
/// that cannot be read this way. `moments` tells what is worth showing of it.
pub fn live(
    item: &MediaItem,
    track: u32,
    moments: impl FnOnce() -> Option<Vec<f64>>,
) -> Option<Live> {
    let film = film(item)?;
    let analysis = item.audio_analysis.as_ref();
    let track = tracks(item).iter().find(|held| held.index == track);
    let heard = track.map(|track| Heard {
        track,
        speech: analysis.and_then(AudioAnalysis::speech),
    });
    Live::of(&film, heard, moments)
        .inspect_err(|unread| debug!(item = %item.id, %unread, "no clip read from the film"))
        .ok()
}

fn film(item: &MediaItem) -> Option<Film> {
    Some(Film {
        input: item.abs_path.as_deref()?.into(),
        duration: Duration::from_millis(item.duration_ms?),
        video: item.video.clone(),
        sound: heard_in(item, None),
    })
}

#[cfg(test)]
mod tests;
