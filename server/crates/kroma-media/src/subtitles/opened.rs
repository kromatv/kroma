use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::SystemTime;

use kv1::Captions;
use tracing::debug;

const HELD: usize = 8;

struct Opened {
    path: PathBuf,
    changed: Option<SystemTime>,
    captions: Arc<Captions>,
}

static OPENED: Mutex<Vec<Opened>> = Mutex::new(Vec::new());

/// The subtitles of the film at `path`, whose index is read once while it is
/// asked for. `None` for a film this process does not read.
pub(super) fn captions(path: &Path) -> Option<Arc<Captions>> {
    captions_among(&OPENED, path)
}

fn captions_among(films: &Mutex<Vec<Opened>>, path: &Path) -> Option<Arc<Captions>> {
    let changed = std::fs::metadata(path).and_then(|file| file.modified()).ok();
    let mut opened = films.lock().unwrap_or_else(PoisonError::into_inner);
    if let Some(at) = opened.iter().position(|one| one.path == path && one.changed == changed) {
        let one = opened.remove(at);
        let captions = Arc::clone(&one.captions);
        opened.push(one);
        return Some(captions);
    }
    drop(opened);
    let captions = Captions::open(path)
        .inspect_err(|unread| debug!(film = %path.display(), %unread, "its subtitles are left to ffmpeg"))
        .ok()?;
    let captions = Arc::new(captions);
    let mut opened = films.lock().unwrap_or_else(PoisonError::into_inner);
    opened.retain(|one| one.path != path);
    if opened.len() >= HELD {
        opened.remove(0);
    }
    opened.push(Opened { path: path.to_owned(), changed, captions: Arc::clone(&captions) });
    Some(captions)
}

#[cfg(test)]
mod tests {
    use std::process::Command;
    use std::time::Duration;

    use kroma_testing::temp_dir;

    use super::*;
    use crate::input;

    fn film(at: PathBuf) -> PathBuf {
        let srt = at.with_extension("srt");
        std::fs::write(&srt, "1\n00:00:01,000 --> 00:00:02,000\nBonjour\n").expect("the lines");
        let ran = Command::new("ffmpeg")
            .args(["-v", "error", "-nostdin"])
            .args(input::file(&srt))
            .args(["-c:s", "srt"])
            .arg(&at)
            .status()
            .expect("run ffmpeg");
        assert!(ran.success());
        at
    }

    fn is_the_same(one: Option<&Arc<Captions>>, other: Option<&Arc<Captions>>) -> bool {
        one.zip(other).is_some_and(|(one, other)| Arc::ptr_eq(one, other))
    }

    #[test]
    fn the_index_of_a_film_is_read_again_only_once_the_film_changed() {
        let dir = temp_dir("opened-once");
        let film = film(dir.path().join("film.mkv"));
        let films = Mutex::default();

        let first = captions_among(&films, &film);
        let again = captions_among(&films, &film);
        let file = std::fs::File::options().write(true).open(&film).expect("the film");
        file.set_modified(SystemTime::now() + Duration::from_secs(60)).expect("touch it");
        let changed = captions_among(&films, &film);

        assert!(is_the_same(first.as_ref(), again.as_ref()));
        assert!(changed.is_some() && !is_the_same(first.as_ref(), changed.as_ref()));
        assert_eq!(films.lock().unwrap().len(), 1);
    }

    #[test]
    fn the_film_asked_for_the_longest_ago_makes_room_for_one_more() {
        let dir = temp_dir("opened-many");
        let film = film(dir.path().join("0.mkv"));
        let copy = |nth: usize| {
            let copy = dir.path().join(format!("{nth}.mkv"));
            std::fs::copy(&film, &copy).expect("a copy");
            copy
        };
        let others: Vec<PathBuf> = (1..=HELD).map(copy).collect();
        let films = Mutex::default();
        others[..HELD - 1].iter().chain([&film]).for_each(|path| drop(captions_among(&films, path)));

        captions_among(&films, &others[0]);
        captions_among(&films, &others[HELD - 1]);

        let held: Vec<PathBuf> = films.lock().unwrap().iter().map(|one| one.path.clone()).collect();
        assert_eq!(held.len(), HELD);
        assert!(held.contains(&others[0]) && held.contains(&film));
        assert!(!held.contains(&others[1]));
    }
}
