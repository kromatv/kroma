use std::path::{Path, PathBuf};

use kroma_media::external_subtitles::ExternalSubtitle;
use kroma_media::offline::Subtitle;

use crate::infra::subtitles;
use crate::state::SharedState;

/// The WebVTT of the `nth` text subtitle file beside `abs`, or `None` when there
/// is no such file.
///
/// It is converted once and cached under the sidecar's own path and mtime, so a
/// replaced `.srt` is read again and a re-encoded video does not throw the
/// conversion away.
pub(super) async fn nth_beside(state: &SharedState, abs: &str, nth: usize) -> Option<Vec<u8>> {
    let beside = state.external_subtitles.clone();
    let (abs, data_dir) = (abs.to_string(), state.config.data_dir.clone());
    tokio::task::spawn_blocking(move || {
        let found = beside.of(&abs).into_iter().nth(nth)?;
        std::fs::read(converted(&found, &data_dir)?).ok()
    })
    .await
    .ok()
    .flatten()
}

/// Every text subtitle file beside `abs` that converts, as the WebVTT a
/// download carries, in the order they are offered in.
pub(super) async fn every_beside(state: &SharedState, abs: &str) -> Vec<Subtitle> {
    let beside = state.external_subtitles.clone();
    let (abs, data_dir) = (abs.to_string(), state.config.data_dir.clone());
    tokio::task::spawn_blocking(move || {
        beside
            .of(&abs)
            .iter()
            .filter_map(|found| {
                Some(Subtitle::File {
                    path: converted(found, &data_dir)?,
                    language: found.language.map(str::to_owned),
                })
            })
            .collect()
    })
    .await
    .unwrap_or_default()
}

fn converted(found: &ExternalSubtitle, data_dir: &Path) -> Option<PathBuf> {
    let source = found.path.to_string_lossy().into_owned();
    let cache = subtitles::cache_path(data_dir, &source, 0);
    if cache.is_file() {
        return Some(cache);
    }
    match kroma_media::external_subtitles::to_vtt(&found.path, &cache, &|| false) {
        Ok(()) => Some(cache),
        Err(reason) => {
            tracing::warn!(file = %source, error = %reason, "a subtitle file would not convert");
            None
        }
    }
}
