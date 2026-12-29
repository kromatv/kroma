use super::StreamMode;
use super::key::session_key;
use crate::VideoEngine;

/// What a master request asks for: the program, the stream wanted out of it, and
/// an opaque id for the player asking.
///
/// `anchor` is the start in seconds (input `-ss`, 0 = start) and `audio` the
/// audio-relative track index. `source` is the file's own frame size where the
/// catalog knows it, which is what a re-encode has to decode before it can
/// encode anything. Two requests carrying the same `opener` are the same player,
/// which is how a seek is told from a second viewer on the same title; `None`
/// is a caller that presented no credential, and matches nobody.
pub struct Asked<'a> {
    pub item_id: &'a str,
    pub input: &'a str,
    pub opener: Option<&'a str>,
    pub audio: u32,
    pub mode: StreamMode,
    pub anchor: u64,
    pub source: Option<(u32, u32)>,
    pub engine: VideoEngine,
    /// How loud speech is in it, in LUFS, where that was measured.
    pub speech: Option<f64>,
}

impl Asked<'_> {
    pub(super) fn key(&self) -> String {
        session_key(self.item_id, self.mode, self.anchor, self.audio)
    }
}
