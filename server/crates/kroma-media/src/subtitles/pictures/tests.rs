use kroma_testing::{TempDir, blu_ray, temp_dir};

use super::*;

const OF_THE_SUBTITLES: &[u8] = &[0xf7, 0x81, 2, 0xf1];
const OF_NO_TRACK: &[u8] = &[0xf7, 0x81, 9, 0xf1];
const CLEARED: &[u8] = &[0x16, 0, 11, 7, 128, 4, 56, 0x10, 0, 1];

struct Film {
    at: std::path::PathBuf,
    _dir: TempDir,
}

impl Film {
    fn new(name: &str) -> Self {
        let dir = temp_dir(name);
        Self { at: blu_ray(dir.path()), _dir: dir }
    }

    /// When something comes up within `span`, when it goes and how many pictures it is.
    fn shown(&self, span: Range<i64>) -> Vec<(i64, usize)> {
        let stretch = stretch(&self.at, 0, span).unwrap().expect("a track of pictures");
        stretch.shown.iter().map(|shown| (shown.from, shown.pictures.len())).collect()
    }

    fn with(self, found: &[u8], written: &[u8]) -> Self {
        let mut bytes = std::fs::read(&self.at).expect("the film");
        let places: Vec<usize> = (0..bytes.len() - found.len())
            .filter(|at| bytes[*at..].starts_with(found))
            .collect();
        assert!(!places.is_empty());
        for at in places {
            bytes[at..at + written.len()].copy_from_slice(written);
        }
        std::fs::write(&self.at, bytes).expect("write the film again");
        self
    }
}

#[test]
fn a_stretch_holds_what_comes_up_in_it() {
    let film = Film::new("pictures-of-a-stretch");

    assert_eq!(film.shown(0..60_000), [(1_000, 1), (3_000, 0)]);
    assert_eq!(film.shown(60_000..120_000), [(3_000, 0), (65_000, 1)]);
}

#[test]
fn a_stretch_begins_with_what_is_on_screen_already() {
    let film = Film::new("pictures-on-screen-already");

    assert_eq!(film.shown(2_000..10_000), [(1_000, 1), (3_000, 0)]);
    assert_eq!(film.shown(66_000..70_000), [(65_000, 1)]);
}

#[test]
fn a_film_whose_index_leaves_its_subtitles_out_shows_the_same() {
    let film = Film::new("pictures-not-in-the-index").with(OF_THE_SUBTITLES, OF_NO_TRACK);

    assert_eq!(film.shown(60_000..120_000), [(65_000, 1)]);
    assert_eq!(film.shown(10_000..20_000), [(3_000, 0)]);
}

#[test]
fn a_damaged_picture_is_passed_over() {
    let film = Film::new("pictures-damaged").with(CLEARED, &[0x99]);

    assert_eq!(film.shown(0..60_000), [(1_000, 1)]);
}

#[test]
fn a_picture_is_a_png_with_its_place_on_the_frame() {
    let film = Film::new("pictures-placed");

    let shown = stretch(&film.at, 0, 0..2_000).unwrap().expect("pictures").shown;

    let [Shown { screen, ratio, pictures, .. }] = &shown[..] else { panic!("{shown:?}") };
    assert_eq!((*screen, *ratio), ((1920, 1080), 1920.0 / 1080.0));
    let placed = &pictures[0];
    assert_eq!((placed.x, placed.y, placed.width, placed.height), (956, 900, 4, 2));
    assert!(STANDARD.decode(&placed.png).unwrap().starts_with(b"\x89PNG"));
}

#[test]
fn a_track_that_is_no_picture_has_none() {
    let film = Film::new("pictures-of-no-track");

    assert!(stretch(&film.at, 1, 0..60_000).unwrap().is_none());
    assert!(stretch(Path::new("/nowhere/film.mkv"), 0, 0..60_000).unwrap().is_none());
}

#[test]
fn only_a_matroska_film_with_subtitles_of_a_disc_has_pictures() {
    assert!(are_drawn("pgs", "mkv"));
    assert!(are_drawn("dvd_subtitle", "matroska"));
    assert!(!are_drawn("subrip", "mkv"));
    assert!(!are_drawn("pgs", "mp4"));
    assert!(!are_drawn("dvb_subtitle", "mkv"));
}
