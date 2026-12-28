use std::ffi::OsStr;
use std::path::PathBuf;
use std::process::Command;

use super::*;
use crate::db::art_beside::{poster_of, source_of};
use crate::db::metadata_core::ITEM;
use crate::infra::probe::Ffprobe;
use crate::test_support::{seed_movie, test_state};

fn picture(stream: u32, name: Option<&str>, (width, height): (u32, u32)) -> AttachedPicture {
    AttachedPicture {
        stream,
        name: name.map(String::from),
        width,
        height,
    }
}

fn roles(picked: &[Picked<'_>]) -> Vec<(&'static str, u32)> {
    picked
        .iter()
        .map(|(role, picture)| (*role, picture.stream))
        .collect()
}

fn made(graph: &str, args: &[&OsStr]) -> bool {
    let status = Command::new("ffmpeg")
        .args(["-y", "-loglevel", "error"])
        .args(kroma_media::input::generated(graph))
        .args(args)
        .status();
    matches!(status, Ok(s) if s.success())
}

fn film_with_a_cover(state: &SharedState) -> Option<PathBuf> {
    let cover = state.config.data_dir.join("cover.jpg");
    let film = state.config.data_dir.join("film.mkv");
    let still = ["-frames:v".as_ref(), "1".as_ref(), cover.as_os_str()];
    let attach = [
        "-t".as_ref(),
        "1".as_ref(),
        "-attach".as_ref(),
        cover.as_os_str(),
        "-metadata:s:t:0".as_ref(),
        "mimetype=image/jpeg".as_ref(),
        film.as_os_str(),
    ];
    let made =
        made("testsrc=size=400x600:rate=1", &still) && made("testsrc=size=64x36:rate=5", &attach);
    made.then_some(film)
}

fn seed_film_at(state: &SharedState, film: &Path) {
    seed_movie(state, "m");
    state
        .db
        .execute(
            "UPDATE files SET abs_path = ?1, probed = 1 WHERE id = 'm-f'",
            [film.to_string_lossy()],
        )
        .unwrap();
}

fn probing_with_ffprobe(state: &SharedState) -> Probing {
    Probing {
        ffprobe: Ffprobe::default(),
        ..Probing::of(state)
    }
}

#[test]
fn a_film_takes_its_portrait_cover_as_poster_and_leaves_the_others() {
    let pictures = [
        picture(2, Some("cover.jpg"), (600, 900)),
        picture(3, Some("cover_land.jpg"), (1066, 600)),
        picture(4, Some("small_cover.jpg"), (120, 180)),
    ];

    let picked = pick(&pictures, false);

    assert_eq!(roles(&picked), vec![(POSTER, 2)]);
}

#[test]
fn an_mp4_cover_with_no_name_is_a_films_poster() {
    let pictures = [picture(2, None, (600, 900))];

    let picked = pick(&pictures, false);

    assert_eq!(roles(&picked), vec![(POSTER, 2)]);
}

#[test]
fn a_named_cover_comes_before_one_with_no_name() {
    let pictures = [
        picture(2, None, (600, 900)),
        picture(3, Some("Poster.PNG"), (600, 900)),
    ];

    let picked = pick(&pictures, false);

    assert_eq!(roles(&picked), vec![(POSTER, 3)]);
}

#[test]
fn a_films_backdrop_and_logo_are_taken_by_their_names() {
    let pictures = [
        picture(2, Some("fanart.jpg"), (1920, 1080)),
        picture(3, Some("clearlogo.png"), (800, 310)),
    ];

    let picked = pick(&pictures, false);

    assert_eq!(roles(&picked), vec![(BACKDROP, 2), (LOGO, 3)]);
}

#[test]
fn a_picture_named_for_another_role_is_never_a_films_poster() {
    let pictures = [picture(2, Some("fanart.jpg"), (600, 900))];

    let picked = pick(&pictures, false);

    assert!(picked.is_empty());
}

#[test]
fn an_episode_takes_a_landscape_picture_as_its_thumbnail_thumb_first() {
    let pictures = [
        picture(2, Some("cover.jpg"), (600, 900)),
        picture(3, Some("cover_land.jpg"), (1066, 600)),
        picture(4, Some("thumb.jpg"), (1280, 720)),
    ];

    let picked = pick(&pictures, true);

    assert_eq!(roles(&picked), vec![(STILL, 4)]);
}

#[test]
fn an_episode_never_takes_a_portrait_cover_or_a_logo() {
    let pictures = [
        picture(2, Some("cover.jpg"), (600, 900)),
        picture(3, Some("logo.png"), (800, 310)),
    ];

    let picked = pick(&pictures, true);

    assert!(picked.is_empty());
}

#[test]
fn a_picture_too_small_to_show_is_passed_over() {
    let pictures = [picture(2, None, (240, 360))];

    let picked = pick(&pictures, false);

    assert!(picked.is_empty());
}

#[test]
fn a_cover_inside_a_film_is_cached_and_kept_as_its_poster() {
    let state = test_state();
    let Some(film) = film_with_a_cover(&state) else {
        return;
    };
    seed_film_at(&state, &film);

    crate::infra::probe::probe_one(
        &probing_with_ffprobe(&state),
        "m-f",
        &film.to_string_lossy(),
        "m",
    )
    .unwrap();

    let url = poster_of(&state.db, ITEM, "m").unwrap().expect("a poster");
    let name = url.trim_start_matches(PUBLIC_PREFIX);
    assert!(name.starts_with(image::EMBEDDED_PREFIX));
    assert!(image::images_dir(&state.config.data_dir)
        .join(name)
        .is_file());
    assert_eq!(
        source_of(&state.db, &url).unwrap().and_then(|s| s.stream),
        Some(1)
    );
}

#[test]
fn a_file_probed_before_pictures_were_read_is_read_once() {
    let state = test_state();
    let Some(film) = film_with_a_cover(&state) else {
        return;
    };
    seed_film_at(&state, &film);

    let probing = probing_with_ffprobe(&state);
    let catalog = probing.bus.catalog_version();

    read_the_unread(&probing).unwrap();

    assert!(poster_of(&state.db, ITEM, "m").unwrap().is_some());
    assert!(art_embedded::unread_files(&state.db).unwrap().is_empty());
    assert_eq!(probing.bus.catalog_version(), catalog + 1);
}

#[test]
fn nothing_left_to_read_changes_no_catalog() {
    let state = test_state();
    let probing = probing_with_ffprobe(&state);
    let catalog = probing.bus.catalog_version();

    read_the_unread(&probing).unwrap();

    assert_eq!(probing.bus.catalog_version(), catalog);
}

#[test]
fn without_ffprobe_no_file_is_read() {
    let state = test_state();
    seed_film_at(&state, Path::new("/media/m.mkv"));

    read_the_files_probed_before(&state).unwrap();

    assert_eq!(art_embedded::unread_files(&state.db).unwrap().len(), 1);
}

#[test]
fn a_file_found_with_no_picture_loses_what_an_earlier_probe_kept() {
    let state = test_state();
    seed_movie(&state, "m");
    let kept = Picture {
        role: POSTER,
        stream: 2,
        url: "/api/images/embedded-old.webp".into(),
    };
    art_embedded::replace(&state.db, "m-f", &[kept]).unwrap();

    keep(&Probing::of(&state), Video::of("m-f", "/media/m.mkv"), &[]).unwrap();

    assert_eq!(poster_of(&state.db, ITEM, "m").unwrap(), None);
}

#[test]
fn a_picture_already_cached_is_not_read_from_the_video_again() {
    let dir = kroma_testing::temp_dir("cached-cover");
    let cached = dir.path().join("cover.webp");
    std::fs::write(&cached, b"POSTER").unwrap();
    let attached = Attached { video: Path::new("/media/gone.mkv"), stream: 2 };

    assert!(extract(attached, &cached, "poster"));

    assert_eq!(std::fs::read(&cached).unwrap(), b"POSTER");
}

#[test]
fn a_picture_that_cannot_be_cached_is_left_out() {
    let state = test_state();
    seed_movie(&state, "m");
    let found = [picture(2, Some("cover.jpg"), (600, 900))];

    keep(
        &Probing::of(&state),
        Video::of("m-f", "/media/gone.mkv"),
        &found,
    )
    .unwrap();

    assert_eq!(poster_of(&state.db, ITEM, "m").unwrap(), None);
}
