use std::cell::Cell;

use anyhow::bail;
use kroma_testing::{temp_dir, TempDir};

use super::*;

const OPENING: Window = Window {
    secs: 300,
    from_end: false,
    duration_s: 1_440.0,
};
const ENDING: Window = Window {
    from_end: true,
    ..OPENING
};

struct Episode {
    folder: TempDir,
    path: PathBuf,
    listened: Cell<u32>,
}

impl Episode {
    fn new() -> Self {
        let folder = temp_dir("kept");
        let path = folder.path().join("episode.mkv");
        fs::write(&path, b"an episode").unwrap();
        Self {
            folder,
            path,
            listened: Cell::new(0),
        }
    }

    fn kept(&self) -> PathBuf {
        self.folder.path().join(FOLDER)
    }

    fn the_one_kept(&self) -> PathBuf {
        let mut files = fs::read_dir(self.kept()).unwrap();
        files.next().unwrap().unwrap().path()
    }

    fn heard(&self, window: Window) -> WindowFp {
        heard(&self.kept(), (&self.path, window), || {
            self.listened.set(self.listened.get() + 1);
            Ok(sound_of(window))
        })
        .unwrap()
    }
}

fn sound_of(window: Window) -> WindowFp {
    WindowFp {
        data: vec![window.secs, 7, u32::MAX],
        window_start_s: if window.from_end { 1_140.5 } else { 0.0 },
        len_s: f64::from(window.secs) - 0.25,
    }
}

#[test]
fn an_episode_is_listened_to_once() {
    let episode = Episode::new();

    let first = [OPENING, ENDING].map(|window| episode.heard(window));
    let again = [OPENING, ENDING].map(|window| episode.heard(window));

    assert_eq!(episode.listened.get(), 2);
    assert_eq!(first, [OPENING, ENDING].map(sound_of));
    assert_eq!(again, first);
}

#[test]
fn a_file_that_changed_is_listened_to_again() {
    let episode = Episode::new();
    episode.heard(OPENING);

    fs::write(&episode.path, b"a better copy of it").unwrap();
    episode.heard(OPENING);

    assert_eq!(episode.listened.get(), 2);
    assert_eq!(fs::read_dir(episode.kept()).unwrap().count(), 1);
}

#[test]
fn another_window_of_the_same_file_is_listened_to() {
    let episode = Episode::new();
    let longer = Window {
        secs: 600,
        ..OPENING
    };
    let of_another_length = Window {
        duration_s: 1_450.0,
        ..OPENING
    };

    episode.heard(OPENING);
    let heard = episode.heard(longer);
    episode.heard(of_another_length);

    assert_eq!(heard, sound_of(longer));
    assert_eq!(episode.listened.get(), 3);
}

#[test]
fn one_cut_short_on_the_disk_is_made_again() {
    let episode = Episode::new();
    episode.heard(OPENING);
    let kept = episode.the_one_kept();
    let whole = fs::read(&kept).unwrap();

    for missing in [15, 23] {
        fs::write(&kept, &whole[..whole.len() - missing]).unwrap();

        assert_eq!(episode.heard(OPENING), sound_of(OPENING));
    }

    assert_eq!(episode.listened.get(), 3);
}

#[test]
fn what_could_not_be_heard_is_tried_again() {
    let episode = Episode::new();

    let failed = heard(&episode.kept(), (&episode.path, OPENING), || {
        bail!("no audio decoded")
    });
    episode.heard(OPENING);

    assert!(failed.is_err());
    assert_eq!(episode.listened.get(), 1);
}

#[test]
fn a_file_that_cannot_be_looked_at_is_left_to_the_one_who_listens() {
    let episode = Episode::new();
    fs::remove_file(&episode.path).unwrap();

    let heard = episode.heard(OPENING);

    assert_eq!(heard, sound_of(OPENING));
    assert!(!episode.kept().exists());
}

#[test]
fn only_those_no_season_asked_for_in_three_months_go() {
    let (idle, asked_for) = (Episode::new(), Episode::new());
    idle.heard(OPENING);
    asked_for.heard(OPENING);
    let last_used = SystemTime::now() - KEPT_FOR - Duration::from_mins(1);
    for episode in [&idle, &asked_for] {
        let kept = episode.the_one_kept();
        let file = File::options().append(true).open(kept).unwrap();
        file.set_modified(last_used).unwrap();
    }
    asked_for.heard(OPENING);

    let gone = [&idle, &asked_for].map(|e| forget_idle(&e.kept(), SystemTime::now()));

    assert_eq!(gone, [1, 0]);
    assert_eq!(asked_for.listened.get(), 1);
}

#[test]
fn a_folder_that_is_not_there_has_nothing_to_forget() {
    let episode = Episode::new();

    assert_eq!(forget_idle(&episode.kept(), SystemTime::now()), 0);
}

#[test]
fn a_whole_film_is_kept_beside_its_windows() {
    let film = Episode::new();
    let sound = || WindowFp {
        data: vec![5, 6],
        window_start_s: 0.0,
        len_s: 1_440.0,
    };
    film.heard(OPENING);

    let first = heard(&film.kept(), (&film.path, Part::Whole), || Ok(sound())).unwrap();
    let again = heard(&film.kept(), (&film.path, Part::Whole), || bail!("heard twice")).unwrap();

    assert_eq!((first, again), (sound(), sound()));
    assert_eq!(film.heard(OPENING), sound_of(OPENING));
    assert_eq!(film.listened.get(), 1);
}
