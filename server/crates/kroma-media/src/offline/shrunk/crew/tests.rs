use kv1::Effort;

use super::*;
use crate::ffmpeg_gate::Footprint;
use crate::offline::tests::light::light_of;
use crate::offline::tests::shrunk::{film, has_run_alone, heavy_film, opened, opened_for, weight_of};

/// The pace of a machine that took an hour for the first second of a film.
fn slowest(seconds: f64) -> Pace {
    let part = Seen { seconds: 1.0, megabits: 300.0 };
    let mut pace = Pace::new(seconds, 1);
    let effort = pace.takes(part, &Now::default());
    let hour = Duration::from_secs(3600);
    pace.made(&Weighed { part, effort: Some(Effort::Less), pictures: 150.0, megabits: 150.0 }, hour);
    assert_eq!(effort, Way::Left);
    pace
}

#[test]
fn a_machine_without_the_time_leaves_a_film_as_it_is() {
    let dir = kroma_testing::temp_dir("offline-shrunk-crew");
    let input = film(dir.path(), "film.mkv", ("bframes=2", "ac3"));
    let whole = opened(&input);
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

#[test]
fn a_film_whose_file_breaks_while_it_is_read_is_not_made() {
    let dir = kroma_testing::temp_dir("offline-shrunk-crew");
    let input = film(dir.path(), "film.mkv", ("bframes=2", "ac3"));
    let whole = opened(&input);
    let file = File::options().write(true).open(&input).unwrap();
    file.set_len(file.metadata().unwrap().len() / 2).unwrap();
    let out = File::create(dir.path().join("film.mp4")).unwrap();

    let made = Crew::new(&whole, None, &|| false).make(out, dir.path());

    let told = made.err().expect("no film").to_string();
    assert_eq!(told, "unexpected end of file");
}

#[test]
fn some_scenes_of_a_film_are_drawn_while_the_others_are_made_smaller() {
    if has_run_alone("shrunk::crew::tests::some_scenes_of_a_film_are_drawn_while_the_others_are_made_smaller") {
        return;
    }
    let dir = kroma_testing::temp_dir("offline-shrunk-crew");
    let input = heavy_film(dir.path(), "film.mkv");
    let gone = || false;
    let chip = || Chip::new((&input, light_of((320, 180))), Footprint::LIGHT, &gone);
    let whole = opened_for(&chip(), &input);
    let at = dir.path().join("film.mp4");

    let crew = Crew::new(&whole, None, &gone).beside(Some(chip()));
    let made = crew.make(File::create(&at).unwrap(), dir.path()).unwrap();

    let all = std::fs::metadata(&input).unwrap().len();
    assert!((made.seconds - whole.seconds()).abs() < 0.1, "{}", made.seconds);
    let smaller = made.seconds - made.drawn - made.left;
    assert!(made.drawn > 5.0 && smaller > 5.0, "{} and {smaller}", made.drawn);
    assert!(made.bytes < all * 3 / 4, "{} of {all}", made.bytes);
    assert_eq!(made.bytes, std::fs::metadata(&at).unwrap().len());
}
