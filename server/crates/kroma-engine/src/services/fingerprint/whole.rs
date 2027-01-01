//! A film's whole sound as the public AcoustID database describes a song, so that one
//! can be looked for in the other.

use std::ffi::OsString;
use std::io::Read;
use std::path::Path;
use std::process::{ChildStdout, Command};

use anyhow::{Context, Result, ensure};
use kroma_media::ffmpeg_gate::{Footprint, behind_playback};
use kroma_media::ffmpeg_run::{Cancel, Terms, run_heard};
use kroma_media::{input, page_cache};
use rusty_chromaprint::{Configuration, Fingerprinter};
use tracing::debug;

use super::by_kv1;

const PIECE: usize = 1 << 16;

fn config() -> Configuration {
    Configuration::preset_test2()
}

/// Listens to `path` from end to end: to its sound number `track` with KV1 where one
/// is given, and with ffmpeg where none is or KV1 does not read the film. `stop` calls
/// it off.
pub fn whole(path: &Path, (track, stop): (Option<usize>, Cancel<'_>)) -> Result<Vec<u32>> {
    if let Some(track) = track {
        match by_kv1::whole(path, &config(), (track, stop)) {
            Ok(heard) => return Ok(heard),
            Err(why) => debug!(input = %path.display(), why, "its sound is left to ffmpeg"),
        }
    }
    by_ffmpeg(path, stop)
}

fn by_ffmpeg(path: &Path, stop: Cancel<'_>) -> Result<Vec<u32>> {
    let mut cmd = Command::new("ffmpeg");
    cmd.args(decode_args(path));
    behind_playback(&mut cmd);
    let _released = page_cache::release_while_reading(path);
    let items = run_heard(cmd, &Terms::unhurried(Footprint::LIGHT, stop), fingerprint)
        .context("fingerprint decode")??;
    ensure!(!items.is_empty(), "no audio decoded from {}", path.display());
    Ok(items)
}

fn decode_args(path: &Path) -> Vec<OsString> {
    let rate = config().sample_rate().to_string();
    let quiet = ["-v", "error", "-nostdin", "-threads", "1"];
    let sound = ["-vn", "-sn", "-dn", "-ac", "1", "-ar", &rate, "-f", "s16le", "-"];
    let of_the_film = input::file(path).into_iter();
    quiet.map(OsString::from).into_iter().chain(of_the_film).chain(sound.map(OsString::from)).collect()
}

fn fingerprint(mut sound: ChildStdout) -> Result<Vec<u32>> {
    let mut print = Fingerprinter::new(&config());
    let begun = print.start(config().sample_rate(), 1);
    begun.map_err(|error| anyhow::anyhow!("fingerprinter start: {error:?}"))?;
    let mut piece = Vec::with_capacity(PIECE);
    while sound.by_ref().take(PIECE as u64).read_to_end(&mut piece)? > 0 {
        print.consume(&super::samples_from_pcm(&piece));
        piece.clear();
    }
    print.finish();
    Ok(print.fingerprint().to_vec())
}

#[cfg(test)]
mod tests;
