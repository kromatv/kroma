//! Which episode each video file of a download is.

use std::path::{Path, PathBuf};

use anyhow::{Result, anyhow, bail};

use kroma_scene::{ParsedRelease, parse_release_name};

use super::naming::stem_of;
use crate::points::torrents::DownloadRow;

pub(super) struct EpisodeFile {
    pub(super) src: PathBuf,
    pub(super) season: u32,
    pub(super) episode: u32,
    pub(super) parsed: ParsedRelease,
}

pub(super) fn names_several_episodes(videos: &[&Path]) -> bool {
    let mut episodes = videos
        .iter()
        .filter_map(|video| parse_release_name(stem_of(video)).episode);
    episodes
        .next()
        .is_some_and(|first| episodes.any(|episode| episode != first))
}

/// The one episode a download was grabbed for. What the grab says of it wins
/// over what the file name says.
pub(super) fn single_episode(row: &DownloadRow, video: &Path) -> Result<EpisodeFile> {
    let parsed = parse_release_name(stem_of(video));
    let grabbed = row
        .episodes
        .as_ref()
        .and_then(|episodes| episodes.first().copied());
    Ok(EpisodeFile {
        src: video.to_path_buf(),
        season: row.season.or(parsed.season).unwrap_or(1),
        episode: grabbed
            .or(parsed.episode)
            .ok_or_else(|| anyhow!("could not determine the episode number"))?,
        parsed,
    })
}

/// Every numbered file of a pack, short of the seasons it was not grabbed for:
/// a complete-series pack carries episodes whose upgrade was never judged.
pub(super) fn pack_episodes(row: &DownloadRow, videos: &[&Path]) -> Result<Vec<EpisodeFile>> {
    let (wanted, others): (Vec<_>, Vec<_>) = videos
        .iter()
        .filter_map(|video| numbered(video, row.season))
        .partition(|file| row.season.is_none_or(|season| season == file.season));
    for EpisodeFile { src, season, .. } in &others {
        tracing::debug!(file = %src.display(), season, "season pack: file from another season, skipped");
    }
    if wanted.is_empty() && !others.is_empty() {
        bail!("season pack held no episode of season {:?}", row.season);
    }
    if wanted.is_empty() {
        bail!("season pack had no files with parsable episode numbers");
    }
    Ok(wanted)
}

fn numbered(video: &Path, grabbed_season: Option<u32>) -> Option<EpisodeFile> {
    let parsed = parse_release_name(stem_of(video));
    let Some(episode) = parsed.episode else {
        tracing::debug!(file = %video.display(), "season pack: no episode marker, skipped");
        return None;
    };
    Some(EpisodeFile {
        src: video.to_path_buf(),
        season: parsed.season.or(grabbed_season).unwrap_or(1),
        episode,
        parsed,
    })
}

#[cfg(test)]
mod tests;
