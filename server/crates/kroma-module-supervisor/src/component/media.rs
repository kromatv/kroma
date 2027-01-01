//! The core's media tools, run on a module's behalf on the files it holds.

use std::fs::File;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

use kroma_media::audio::{Decoding, Pcm, SampleFormat};
use kroma_wasm_host::{AudioDecode, Media, Preopen, SampleFormat as Asked};

use super::files::{is_within, write_whole};
use crate::SoundEngine;

const PRIVATE_TMP: &str = "/tmp";

pub(super) struct ModuleMedia {
    roots: Vec<Preopen>,
    scratch: PathBuf,
    engine: SoundEngine,
    stopping: AtomicBool,
}

fn scratch_beside_tmp(roots: &[Preopen]) -> PathBuf {
    roots
        .iter()
        .find(|root| root.guest == PRIVATE_TMP)
        .and_then(|root| root.host.parent())
        .map_or_else(std::env::temp_dir, Path::to_path_buf)
}

fn on_host(path: &str, roots: &[Preopen]) -> PathBuf {
    let path = Path::new(path);
    roots
        .iter()
        .filter_map(|root| Some((root, path.strip_prefix(&root.guest).ok()?)))
        .max_by_key(|(root, _)| root.guest.len())
        .map_or_else(|| path.to_path_buf(), |(root, rest)| root.host.join(rest))
}

fn pcm_of(request: &AudioDecode) -> Pcm {
    Pcm {
        sample_rate: request.sample_rate,
        channels: request.channels,
        format: match request.format {
            Asked::F32le => SampleFormat::F32le,
            Asked::S16le => SampleFormat::S16le,
        },
    }
}

impl ModuleMedia {
    pub(super) fn new(roots: Vec<Preopen>, engine: SoundEngine) -> Self {
        Self {
            scratch: scratch_beside_tmp(&roots),
            roots,
            engine,
            stopping: AtomicBool::new(false),
        }
    }

    pub(super) fn stop(&self) {
        self.stopping.store(true, Ordering::Relaxed);
    }

    fn source(&self, asked: &str) -> Result<PathBuf, String> {
        let path = on_host(asked, &self.roots);
        if !is_within(&path, &self.roots, false) {
            return Err(format!("{asked} is not in a folder this module holds"));
        }
        let real = std::fs::canonicalize(&path).map_err(|error| format!("{asked}: {error}"))?;
        if !is_within(&real, &self.roots, false) {
            return Err(format!("{asked} is not in a folder this module holds"));
        }
        if is_within(&real, &self.roots, true) {
            return Err(format!(
                "{asked} is in a folder this module may write, and the host decodes only files it cannot change"
            ));
        }
        Ok(real)
    }

    fn destination(&self, asked: &str) -> Result<PathBuf, String> {
        let path = on_host(asked, &self.roots);
        if !is_within(&path, &self.roots, true) {
            return Err(format!("{asked} is not in a folder this module may write"));
        }
        Ok(path)
    }
}

impl Media for ModuleMedia {
    fn decode_audio(&self, request: AudioDecode) -> Result<u64, String> {
        let source = self.source(&request.source)?;
        let destination = self.destination(&request.destination)?;
        let landing = tempfile::Builder::new()
            .prefix("kroma-decode-")
            .tempdir_in(&self.scratch)
            .map_err(|error| format!("make room for the decoded track: {error}"))?;
        let decoded = landing.path().join("track.pcm");
        let decoding = Decoding {
            engine: (self.engine)(),
            cancel: &|| self.stopping.load(Ordering::Relaxed),
        };
        decoding.write((&source, request.track), pcm_of(&request), &decoded)?;
        let mut track =
            File::open(&decoded).map_err(|error| format!("the decoded track: {error}"))?;
        write_whole(&destination, &self.roots, &mut track)
            .map_err(|error| format!("{}: {error}", request.destination))
    }
}

#[cfg(test)]
mod tests;
