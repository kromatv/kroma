use kroma_testing::{temp_dir, TempDir};

use super::*;
use crate::model::{AudioStream, Kind};

fn store() -> (TempDir, Previews) {
    let dir = temp_dir("previews");
    let previews = Previews::new(dir.path());
    std::fs::create_dir_all(&previews.dir).unwrap();
    (dir, previews)
}

fn item(duration_ms: Option<u64>) -> MediaItem {
    MediaItem {
        id: "m1".into(),
        kind: Kind::Movie,
        abs_path: Some("/films/a.mkv".into()),
        duration_ms,
        ..MediaItem::default()
    }
}

#[test]
fn a_player_that_asks_for_av1_gets_h264_while_there_is_no_av1() {
    let (_dir, previews) = store();
    let h264 = previews.file("m1", Format::AV1);

    std::fs::write(previews.dir.join("m1.av1.mp4"), b"clip").unwrap();

    assert_eq!(h264, previews.dir.join("m1.h264.mp4"));
    assert_eq!(
        previews.file("m1", Format::AV1),
        previews.dir.join("m1.av1.mp4")
    );
    assert_eq!(previews.file("m1", Format::H264), h264);
}

#[test]
fn a_viewer_hears_the_clip_in_the_language_they_prefer() {
    let (_dir, previews) = store();
    let track = |index, language: &str| AudioStream {
        index,
        language: Some(language.to_owned()),
        ..AudioStream::default()
    };
    let film = MediaItem {
        audio_tracks: vec![track(0, "eng"), track(1, "fre")],
        ..item(None)
    };

    let french = previews.sound(&film, Some("fr"));
    let default = previews.sound(&film, None);

    assert_eq!(french, Some(previews.dir.join("m1.fr.m4a")));
    assert_eq!(default, Some(previews.dir.join("m1.en.m4a")));
    assert_eq!(previews.sound(&item(None), Some("fr")), None);
}

#[test]
fn a_viewer_hears_scenes_read_from_the_film_in_the_track_they_prefer() {
    let track = |index, language: &str| AudioStream {
        index,
        language: Some(language.to_owned()),
        ..AudioStream::default()
    };
    let film = MediaItem {
        audio_tracks: vec![track(0, "eng"), track(1, "fre")],
        ..item(None)
    };

    let heard = [Some("fr"), Some("ja"), None].map(|language| heard_in(&film, language));

    assert_eq!(heard, [Some(1), Some(0), Some(0)]);
    assert_eq!(heard_in(&item(None), Some("fr")), None);
}

#[test]
fn a_film_out_of_reach_has_no_scenes_to_read() {
    let nowhere = MediaItem {
        abs_path: None,
        ..item(Some(7_200_000))
    };

    assert!(live(&item(Some(7_200_000)), 0, || None).is_none());
    assert!(live(&nowhere, 0, || None).is_none());
}

#[test]
fn clips_are_known_by_the_film_they_were_made_from_until_they_are_invalidated() {
    let (_dir, previews) = store();
    let item = item(Some(7_200_000));
    let making = previews.making(&item, PathBuf::new()).unwrap();

    making.finish("10:20").unwrap();

    assert!(previews.is_made_from("m1", "10:20"));
    assert!(!previews.is_made_from("m1", "10:21"));
    previews.invalidate("m1");
    assert!(!previews.is_made_from("m1", "10:20"));
}

#[test]
fn a_clip_plays_until_every_file_of_the_one_that_replaces_it_is_written() {
    let (_dir, previews) = store();
    let item = item(Some(7_200_000));
    let kinds = ["h264.mp4", "en.m4a"];
    let held = || kinds.map(|kind| std::fs::read(previews.path("m1", kind)).unwrap());
    for kind in kinds {
        std::fs::write(previews.path("m1", kind), b"old").unwrap();
    }
    let making = previews.making(&item, PathBuf::new()).unwrap();

    for kind in kinds {
        std::fs::write(making.ready(kind), b"new").unwrap();
    }
    let under_way = held();
    making.finish("10:20").unwrap();

    assert_eq!((under_way, held()), ([b"old"; 2].map(Vec::from), [b"new"; 2].map(Vec::from)));
}

#[test]
fn the_clips_of_a_title_that_left_go_and_so_does_unfinished_work() {
    let (_dir, previews) = store();
    for file in ["m1.h264.mp4", "m1.from", "gone.h264.mp4", "gone.from"] {
        std::fs::write(previews.dir.join(file), b"x").unwrap();
    }
    std::fs::create_dir_all(previews.dir.join(".making-old/inside")).unwrap();

    previews.keep_only(&HashSet::from(["m1"]));

    let mut left: Vec<String> = std::fs::read_dir(&previews.dir)
        .unwrap()
        .map(|entry| entry.unwrap().file_name().into_string().unwrap())
        .collect();
    left.sort();
    assert_eq!(left, ["m1.from", "m1.h264.mp4"]);
}

#[test]
fn a_title_with_no_known_length_or_no_file_gets_no_clip() {
    let nowhere = MediaItem {
        abs_path: None,
        ..item(Some(7_200_000))
    };

    let can = [item(Some(7_200_000)), item(None), nowhere].map(|item| can_be_made(&item));

    assert_eq!(can, [true, false, false]);
}
