use std::path::{Path, PathBuf};

use super::{begin, files_of, read, READING, TITLES_AT_ONCE};
use crate::domain::media::SubtitleTrack;
use crate::infra::subtitles::cache_path;
use crate::model::MediaItem;
use crate::state::SharedState;
use crate::test_support::test_state;

fn track(codec: &str, language: &str) -> SubtitleTrack {
    SubtitleTrack {
        codec: codec.into(),
        language: Some(language.into()),
        title: None,
        forced: false,
    }
}

fn film_in(folder: &Path) -> MediaItem {
    let film = folder.join("Film.mkv");
    std::fs::write(&film, b"film").unwrap();
    MediaItem {
        id: "film".into(),
        abs_path: Some(film.to_string_lossy().into_owned()),
        subtitles: vec![
            track("subrip", "eng"),
            track("hdmv_pgs_subtitle", "fre"),
            track("subrip", "fre"),
        ],
        ..MediaItem::default()
    }
}

fn inside(state: &SharedState, item: &MediaItem, index: usize) -> PathBuf {
    let abs = item.abs_path.as_deref().unwrap();
    cache_path(&state.config.data_dir, abs, index)
}

#[test]
fn the_scrub_bar_comes_first_then_the_viewer_s_language_then_the_files_beside() {
    let state = test_state();
    let folder = kroma_testing::temp_dir("player-files-order");
    let item = film_in(folder.path());
    let beside = folder.path().join("Film.es.srt");
    std::fs::write(&beside, b"1").unwrap();

    let files = files_of(&state, &item, Some("fr"));

    let mut expected = state.storyboard.files(&item);
    expected.extend([
        inside(&state, &item, 2),
        inside(&state, &item, 0),
        cache_path(&state.config.data_dir, &beside.to_string_lossy(), 0),
    ]);
    assert_eq!(files, expected);
}

#[test]
fn a_title_with_no_file_asks_for_nothing() {
    let files = files_of(&test_state(), &MediaItem::default(), None);

    assert!(files.is_empty());
}

#[test]
fn a_file_not_written_yet_leaves_the_others_read() {
    let folder = kroma_testing::temp_dir("player-files-missing");
    let written = folder.path().join("track.vtt");
    std::fs::write(&written, [7u8; 100]).unwrap();

    let read = read(&[folder.path().join("gone.json"), written]);

    assert_eq!(read, 100);
}

#[tokio::test]
async fn a_title_is_read_unless_two_others_are_being_read() {
    let state = test_state();
    let folder = kroma_testing::temp_dir("player-files-turns");
    let item = film_in(folder.path());
    let kept = inside(&state, &item, 0);
    std::fs::create_dir_all(kept.parent().unwrap()).unwrap();
    std::fs::write(&kept, [7u8; 100]).unwrap();
    let others = READING.acquire_many(TITLES_AT_ONCE as u32).await.unwrap();

    let refused = begin(&state, &item, None).is_none();
    drop(others);
    let bytes = begin(&state, &item, None).unwrap().await.unwrap();

    assert!(refused);
    assert_eq!(bytes, 100);
}
