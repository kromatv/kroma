//! Listens to a film for the songs of its soundtrack.

use std::path::Path;

use anyhow::{ensure, Result};
use kroma_on_screen::songs::{Listening, Song, ITEM_MS};

use crate::db::soundtracks::SoundtrackSong;
use crate::model::{MediaItem, SongHeard};
use crate::services::fingerprint::kept::{self, Part};
use crate::services::fingerprint::{track_for, whole, WindowFp};
use crate::services::jobs::JobContext;
use crate::services::video_engine;

/// Changes whenever the same film and the same songs may give another answer.
pub const EDITION: u32 = 1;

/// The ones of `songs` that are heard in `item`'s file at `path`, in the order of the
/// film.
pub fn heard(
    ctx: &JobContext,
    (item, path): (&MediaItem, &Path),
    songs: Vec<SoundtrackSong>,
) -> Result<Vec<SongHeard>> {
    let film = listened_to(ctx, item, path)?;
    let mut listening = Listening::to(&film);
    let mut names = Vec::with_capacity(songs.len());
    for (number, song) in songs.into_iter().enumerate() {
        ensure!(!ctx.cancelled(), "cancelled");
        let SoundtrackSong { title, artist, length_ms, items } = song;
        listening.look_for(number, &Song { items, length_ms });
        names.push((title, artist));
    }
    let found = listening.found().into_iter().map(|found| {
        let (title, artist) = names[found.number].clone();
        SongHeard {
            title,
            artist,
            start_ms: found.at.from_ms,
            end_ms: found.at.to_ms,
        }
    });
    Ok(found.collect())
}

fn listened_to(ctx: &JobContext, item: &MediaItem, path: &Path) -> Result<Vec<u32>> {
    let track = track_for(video_engine::offered(&ctx.state), &item.audio_tracks);
    let stop = || ctx.cancelled();
    let listen = || {
        let data = whole(path, (track, &stop))?;
        Ok(WindowFp {
            window_start_s: 0.0,
            len_s: data.len() as f64 * ITEM_MS / 1000.0,
            data,
        })
    };
    let folder = ctx.state.config.data_dir.join(kept::FOLDER);
    Ok(kept::heard(&folder, (path, Part::Whole), listen)?.data)
}

#[cfg(test)]
mod tests;
