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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::flags::Audience;
    use crate::test_support::test_state;

    #[test]
    fn films_are_prepared_by_kv1_once_anybody_has_it() {
        let state = test_state();
        let before = offered(&state);

        flags::choose(&state, Flag::Kv1, &Audience::Everyone);

        assert_eq!(
            (before, offered(&state)),
            (VideoEngine::Ffmpeg, VideoEngine::Kv1)
        );
    }
}
