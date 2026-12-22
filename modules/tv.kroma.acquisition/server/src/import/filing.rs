//! Putting the videos of one download on their shelf, each with its subtitles.

use std::path::{Path, PathBuf};

use anyhow::{Result, bail};

use super::content::Content;
use super::episodes::{EpisodeFile, names_several_episodes, pack_episodes, single_episode};
use super::naming::{ImportMeta, episode_ctx, movie_ctx};
use super::place::{Placer, numbered_path};
use super::shelf::Shelf;
use crate::points::torrents::DownloadRow;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum Holding {
    Movie,
    Episode { season: u32, episode: u32 },
}

pub(super) struct Placed {
    pub(super) holding: Holding,
    pub(super) at: String,
}

pub(super) struct Filing<'a> {
    pub(super) row: &'a DownloadRow,
    pub(super) meta: &'a ImportMeta,
    pub(super) content: &'a Content,
    pub(super) main_video: &'a Path,
    pub(super) shelf: &'a Shelf,
    pub(super) placer: Placer<'a>,
}

impl Filing<'_> {
    pub(super) fn place_videos(&self) -> Result<Vec<Placed>> {
        let videos = self.content.videos();
        let episodes = match placed_like(self.row, &videos) {
            "movie" => return Ok(vec![self.place_film()?]),
            "episode" => vec![single_episode(self.row, self.main_video)?],
            "season" => pack_episodes(self.row, &videos)?,
            other => bail!("unknown download kind {other:?}"),
        };
        let mut placed = Vec::new();
        for file in &episodes {
            placed.push(self.place_episode(file, &placed)?);
        }
        Ok(placed)
    }

    fn place_film(&self) -> Result<Placed> {
        let src = self.main_video;
        let dest = self.shelf.film_path(&movie_ctx(self.meta, src), src);
        Ok(Placed {
            holding: Holding::Movie,
            at: self.place(src, &dest)?,
        })
    }

    fn place_episode(&self, file: &EpisodeFile, placed: &[Placed]) -> Result<Placed> {
        let ctx = episode_ctx(self.meta, file);
        let dest = apart_from(placed, self.shelf.episode_path(&ctx, &file.src));
        Ok(Placed {
            holding: Holding::Episode {
                season: file.season,
                episode: file.episode,
            },
            at: self.place(&file.src, &dest)?,
        })
    }

    fn place(&self, src: &Path, dest: &Path) -> Result<String> {
        let at = self
            .placer
            .place_with_subtitles(src, self.content.files(), dest)?;
        Ok(at.to_string_lossy().into_owned())
    }
}

fn apart_from(placed: &[Placed], dest: PathBuf) -> PathBuf {
    let is_taken = |path: &Path| placed.iter().any(|file| Path::new(&file.at) == path);
    if is_taken(&dest) {
        numbered_path(&dest, is_taken)
    } else {
        dest
    }
}

fn placed_like<'a>(row: &'a DownloadRow, videos: &[&Path]) -> &'a str {
    match row.kind.as_str() {
        "episode" if names_several_episodes(videos) => "season",
        kind => kind,
    }
}
