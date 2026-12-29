//! What works on a film: KV1 for whoever has it switched on, ffmpeg otherwise.

use kroma_media::VideoEngine;

use crate::domain::flags::Flag;
use crate::domain::User;
use crate::services::flags;
use crate::state::SharedState;

pub fn given_to(state: &SharedState, user: &User) -> VideoEngine {
    if flags::is_on(state, Flag::Kv1, user) {
        VideoEngine::Kv1
    } else {
        VideoEngine::Ffmpeg
    }
}

/// What prepares a film for everyone at once: KV1 once anybody has it.
pub fn offered(state: &SharedState) -> VideoEngine {
    if flags::is_offered(state, Flag::Kv1) {
        VideoEngine::Kv1
    } else {
        VideoEngine::Ffmpeg
    }
}
