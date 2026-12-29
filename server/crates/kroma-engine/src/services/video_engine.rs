//! What works on a film: KV1 for whoever has it switched on, ffmpeg otherwise.

use kroma_media::VideoEngine;
use kroma_media::subtitles::pictures::are_drawn;

use crate::domain::flags::Flag;
use crate::domain::User;
use crate::domain::media::SubtitleTrack;
use crate::model::MediaItem;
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

/// Tells which subtitles of `item` are pictures that KV1 gives a player.
pub fn mark_drawn(item: &mut MediaItem) {
    for file in &mut item.files {
        mark(&mut file.subtitles, &file.container);
    }
    mark(&mut item.subtitles, &item.container);
}

fn mark(tracks: &mut [SubtitleTrack], container: &str) {
    for track in tracks {
        track.pictures = are_drawn(&track.codec, container);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::flags::Audience;
    use crate::services::demo::demo_data;
    use crate::test_support::test_state;

    #[test]
    fn the_subtitles_that_are_pictures_are_told_from_those_that_are_text() {
        let mut item = demo_data().items[0].clone();
        let text = item.subtitles[0].clone();
        let disc = SubtitleTrack { codec: "pgs".to_owned(), ..text.clone() };
        let tracks = vec![text, disc];
        "mkv".clone_into(&mut item.container);
        item.subtitles.clone_from(&tracks);
        item.files[0].container.clone_from(&item.container);
        item.files[0].subtitles = tracks;

        mark_drawn(&mut item);

        let drawn = |tracks: &[SubtitleTrack]| -> Vec<bool> {
            tracks.iter().map(|track| track.pictures).collect()
        };
        assert_eq!(drawn(&item.subtitles), [false, true]);
        assert_eq!(drawn(&item.files[0].subtitles), [false, true]);
    }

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
