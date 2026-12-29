use std::sync::Arc;

use kroma_testing::{TempDir, clip, temp_dir};
use kv1::{Film, Wanted};

use super::Shelf;

/// Six seconds of film read by this process, from its first second.
pub(in crate::hls) fn film_read_here() -> (Shelf, TempDir) {
    let dir = temp_dir("a-film-on-a-shelf");
    let clip = clip(dir.path());
    let film = Film::open(&clip, &[(0, Wanted::Kept)]).expect("a film read here");
    let showing = film.from(0.0).expect("a showing of it");
    (Shelf::of(&Arc::new(showing)), dir)
}
