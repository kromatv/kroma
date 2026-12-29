//! What works on a film: KV1 for whoever has it switched on, ffmpeg otherwise.

use kroma_media::VideoEngine;

use crate::domain::flags::Flag;
use crate::domain::User;
use crate::services::flags;
use crate::state::SharedState;

pub fn given_to(state: &SharedState, user: &User) -> VideoEngine {
    match flags::is_on(state, Flag::Kv1, user) {
        true => VideoEngine::Kv1,
        false => VideoEngine::Ffmpeg,
    }
}
