//! When each member of the cast is on screen in a file (PLAY-79).

use serde::{Deserialize, Serialize};

/// One member of the cast and the stretches of a media file they are seen in, in
/// its order. `tmdb_id` is absent for one no provider knows.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersonSeen {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tmdb_id: Option<u64>,
    pub seen: Vec<Stretch>,
}

/// A stretch of a media file, its bounds in milliseconds.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Stretch {
    pub start_ms: u64,
    pub end_ms: u64,
}
