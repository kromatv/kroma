//! The songs a film plays, as the player names them (PLAY-81).

use serde::{Deserialize, Serialize};

/// One song heard in a media file, bounds in milliseconds. A song heard twice is
/// two of these. `artist` is absent when its catalogue names none.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SongHeard {
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub artist: Option<String>,
    pub start_ms: u64,
    pub end_ms: u64,
}
