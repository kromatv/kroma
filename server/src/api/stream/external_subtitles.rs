use std::collections::BTreeSet;

use kroma_media::offline::Subtitle;
use tokio::sync::Mutex;

use crate::infra::subtitles::converted;
use crate::state::SharedState;

static LOOKED_AT: Mutex<BTreeSet<String>> = Mutex::const_new(BTreeSet::new());

/// Converts every text subtitle file beside `abs` behind the request that is
/// about to offer them, so the first one chosen is a file already written. One
/// title at a time, and once per title since the server started.
pub(crate) fn convert_ahead(state: &SharedState, abs: String) {
    let state = state.clone();
    tokio::spawn(async move {
        let mut looked_at = LOOKED_AT.lock().await;
        if looked_at.insert(abs.clone()) {
            every_beside(&state, &abs).await;
        }
    });
}

/// The WebVTT of the `nth` text subtitle file beside `abs`, or `None` when there
/// is no such file.
pub(super) async fn nth_beside(state: &SharedState, abs: &str, nth: usize) -> Option<Vec<u8>> {
    let beside = state.external_subtitles.clone();
    let (abs, data_dir) = (abs.to_string(), state.config.data_dir.clone());
    tokio::task::spawn_blocking(move || {
        let found = beside.of(&abs).into_iter().nth(nth)?;
        std::fs::read(converted(&data_dir, &found.path)?).ok()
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
                    path: converted(&data_dir, &found.path)?,
                    language: found.language.map(str::to_owned),
                })
            })
            .collect()
    })
    .await
    .unwrap_or_default()
}
