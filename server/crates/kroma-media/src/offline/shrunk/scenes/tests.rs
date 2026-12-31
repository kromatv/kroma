use std::path::Path;

use super::*;
use crate::ffmpeg_gate::{self, Footprint};
use crate::offline::tests::light::light_on_the_cpu;
use crate::offline::tests::shrunk::{film, has_run_alone};

fn scenes_of(film: &Path) -> Scenes<'_> {
    Scenes::new(Chip::new((film, light_on_the_cpu()), Footprint::LIGHT, &|| false))
}

/// Asks for so many parts of so many seconds after each other. Answers which of them a
/// scene begins with, and where it comes from.
fn ask(scenes: &Scenes, (parts, seconds): (usize, f64)) -> Vec<(usize, Answer)> {
    let each = (0..parts).filter_map(|nth| {
        let from = nth as f64 * seconds;
        Some((nth, scenes.draw((from, Some(from + seconds)), seconds)?))
    });
    each.collect()
}

fn begins(answers: &[(usize, Answer)]) -> Vec<usize> {
    answers.iter().map(|(nth, _)| *nth).collect()
}

#[test]
fn a_scene_has_no_more_than_so_many_seconds_or_parts() {
    let film = Path::new("film.mkv");

    let long = ask(&scenes_of(film), (7, 10.0));
    let short = ask(&scenes_of(film), (40, 0.1));

    assert_eq!(begins(&long), [0, 3, 6]);
    assert_eq!(begins(&short), [0, 16, 32]);
}

#[test]
fn a_part_after_one_that_is_not_drawn_begins_a_scene() {
    let scenes = scenes_of(Path::new("film.mkv"));

    let first = ask(&scenes, (2, 3.0));
    scenes.cut();
    let second = ask(&scenes, (2, 3.0));

    assert_eq!([begins(&first), begins(&second)], [[0], [0]]);
    assert_eq!(scenes.pace().map(|chip| chip.waiting), Some(12.0));
}

#[test]
fn the_scenes_are_drawn_and_tell_what_the_chip_does() {
    if has_run_alone("shrunk::scenes::tests::the_scenes_are_drawn_and_tell_what_the_chip_does") {
        return;
    }
    let dir = kroma_testing::temp_dir("offline-shrunk-scenes");
    let input = film(dir.path(), "film.mkv", ("bframes=2", "ac3"));
    let scenes = scenes_of(&input);
    let before = scenes.pace().expect("a chip that draws");

    let answers = ask(&scenes, (20, 3.0));
    scenes.end();
    scenes.work();

    let after = scenes.pace().expect("a chip that draws");
    assert_eq!(begins(&answers), [0, 10]);
    assert!(answers.iter().all(|(_, answer)| answer.recv().is_ok()));
    assert_eq!([before.speed, before.megabits, before.waiting], [6.0, 2.0, 0.0]);
    assert!(after.speed > 6.0 && after.megabits < 2.0, "{after:?}");
    assert_eq!(after.waiting, 0.0);
}

#[test]
fn a_chip_that_gives_way_to_whoever_watches_draws_again_after() {
    let dir = kroma_testing::temp_dir("offline-shrunk-scenes-held");
    let input = film(dir.path(), "film.mkv", ("bframes=2", "ac3"));
    let scenes = scenes_of(&input);
    let watched = ffmpeg_gate::reserve();

    let answers = ask(&scenes, (20, 3.0));
    scenes.end();
    scenes.work();
    drop(watched);

    let after = scenes.pace().expect("a chip that draws");
    assert!(answers.iter().all(|(_, answer)| answer.recv().is_err()));
    assert_eq!([after.speed, after.megabits, after.waiting], [6.0, 2.0, 0.0]);
}

#[test]
fn nothing_comes_from_a_chip_that_failed() {
    if has_run_alone("shrunk::scenes::tests::nothing_comes_from_a_chip_that_failed") {
        return;
    }
    let scenes = scenes_of(Path::new("/no/such/film.mkv"));

    let answers = ask(&scenes, (20, 3.0));
    scenes.end();
    scenes.work();

    assert!(answers.iter().all(|(_, answer)| answer.recv().is_err()));
    assert_eq!(scenes.pace(), None);
}
