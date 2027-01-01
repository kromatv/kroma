//! What decodes the sound of a film for a module.

use std::sync::Arc;

use kroma_engine::services::video_engine;
use kroma_engine::state::SharedState;
use kroma_module_supervisor::SoundEngine;

/// The engine that is on for everybody: a module works for no account in particular.
pub fn sound_engine_of(state: SharedState) -> SoundEngine {
    Arc::new(move || video_engine::offered(&state))
}

#[cfg(test)]
mod tests {
    use kroma_engine::model::flags::{Audience, Flag};
    use kroma_engine::services::flags;
    use kroma_media::VideoEngine;

    use super::*;
    use crate::api::test_support::test_app;

    #[tokio::test]
    async fn a_module_gets_its_sound_from_kv1_once_that_is_on_for_everybody() {
        let t = test_app();
        let engine = sound_engine_of(t.state.clone());

        let before = engine();
        flags::choose(&t.state, Flag::Kv1, &Audience::Everyone);

        assert_eq!((before, engine()), (VideoEngine::Ffmpeg, VideoEngine::Kv1));
    }
}
