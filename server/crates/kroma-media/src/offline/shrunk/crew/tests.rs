use kv1::{Film, Wanted};

use super::*;
use crate::offline::tests::shrunk::{film, weight_of};

/// The pace of a machine that took an hour for the first second of a film.
fn slowest(seconds: f64) -> Pace {
    let part = Seen { seconds: 1.0, megabits: 300.0 };
    let mut pace = Pace::new(seconds, 1);
    let effort = pace.takes(part, (Duration::ZERO, None));
    let hour = Duration::from_secs(3600);
    pace.made(&Weighed { part, effort: Some(Effort::Less), pictures: 150.0, megabits: 150.0 }, hour);
    assert_eq!(effort, None);
    pace
}

#[test]
fn a_machine_without_the_time_leaves_a_film_as_it_is() {
    let dir = kroma_testing::temp_dir("offline-shrunk-crew");
    let input = film(dir.path(), "film.mkv", ("bframes=2", "ac3"));
    let opened = Film::open(&input, &[(0, Wanted::Kept)]).expect("a film read here");
    let whole = Whole::smaller(opened, Vec::new()).expect("a film made smaller here");
    let crew = Crew {
        pace: Mutex::new(slowest(whole.seconds())),
        ..Crew::new(&whole, None, &|| false)
    };
    let at = dir.path().join("film.mp4");

    let made = crew.make(File::create(&at).unwrap(), dir.path()).unwrap();

    assert_eq!(made.bytes, std::fs::metadata(&at).unwrap().len());
    assert!((made.seconds - whole.seconds()).abs() < 0.1, "{}", made.seconds);
    assert_eq!(made.left, made.seconds);
    for stream in ["v:0", "a:0"] {
        assert_eq!(weight_of(&at, stream), weight_of(&input, stream));
    }
}
