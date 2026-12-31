use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::sync_channel;
use std::time::Instant;

use kv1::Part;

use super::*;
use crate::ffmpeg_gate::Footprint;
use crate::offline::light::{Chip, Scene};
use crate::offline::tests::light::light_of;
use crate::offline::tests::shrunk::{film, has_run_alone, opened, opened_for};

/// How long a part waits to be written after so many `bytes` while someone watches, called
/// off after two seconds.
fn waits(bytes: u64, interest: &Interest) -> Duration {
    let dir = kroma_testing::temp_dir("offline-shrunk-written");
    let input = film(dir.path(), "film.mkv", ("bframes=2", "ac3"));
    let whole = opened(&input);
    let out = File::create(dir.path().join("film.mp4")).unwrap();
    let is_late = AtomicBool::new(false);
    let gone = || is_late.load(Ordering::Relaxed);
    let watched = ffmpeg_gate::reserve();

    let took = thread::scope(|threads| {
        let mut written = Written::new((&whole, out), Some(interest), &gone);
        written.made.bytes = bytes;
        let begun = Instant::now();
        let waited = threads.spawn(move || {
            written.give_way();
            begun.elapsed()
        });
        while !waited.is_finished() && begun.elapsed() < Duration::from_secs(2) {
            thread::sleep(Duration::from_millis(10));
        }
        is_late.store(true, Ordering::Relaxed);
        waited.join().unwrap()
    });

    drop(watched);
    took
}

#[test]
fn a_file_is_not_written_long_before_the_phone_takes_it_while_someone_watches() {
    let interest = Interest::in_film("film.mkv".into());
    let two = Duration::from_secs(2);

    let untaken = waits(1 << 30, &interest);
    let mut taker = interest.follow();
    taker.asks();
    let [near, far] = [1 << 20, 1 << 30].map(|bytes| waits(bytes, &interest));

    assert!(untaken >= NAP && untaken < two, "{untaken:?}");
    assert!(near < NAP, "{near:?}");
    assert!(far >= two, "{far:?}");
}

/// The runs of samples in `file` that say which way they are coded in, and which it is.
fn coded_anew(file: &Path) -> Vec<u8> {
    const SAYS_WHICH: u8 = 2;
    let bytes = std::fs::read(file).unwrap();
    let heads = bytes.windows(16).filter(|head| head.starts_with(b"tfhd"));
    heads
        .filter(|head| head[7] & SAYS_WHICH != 0)
        .map(|head| head[15])
        .collect()
}

#[test]
fn every_part_of_a_scene_is_written_as_it_was_drawn() {
    if has_run_alone(
        "shrunk::crew::written::tests::every_part_of_a_scene_is_written_as_it_was_drawn",
    ) {
        return;
    }
    let dir = kroma_testing::temp_dir("offline-shrunk-written");
    let input = film(dir.path(), "film.mkv", ("bframes=2", "ac3"));
    let gone = || false;
    let chip = Chip::new((&input, light_of((128, 72))), Footprint::LIGHT, &gone);
    let whole = opened_for(&chip, &input);
    let mut parts = whole.from(0).unwrap().0;
    let parts = std::iter::from_fn(|| parts.read().unwrap()).filter(|part| part.weight().1 > 0);
    let parts: Vec<Part> = parts.take(2).collect();
    let scene = Scene {
        from: parts[0].times().0,
        until: parts[1].times().1,
        parts: parts.iter().map(|part| part.times().0).collect(),
    };
    let (place, answer) = sync_channel(1);
    place
        .send(Redrawn::read(chip.draw(&scene).unwrap()).unwrap())
        .unwrap();
    let at = dir.path().join("film.mp4");
    let mut written = Written::new((&whole, File::create(&at).unwrap()), None, &gone);

    for (part, answer) in parts.into_iter().zip([Some(answer), None]) {
        let seconds = part.weight().0;
        written
            .add(Done {
                bytes: Bytes::Drawn(part.set_aside(), answer),
                seconds,
            })
            .unwrap();
    }

    assert_eq!(coded_anew(&at), [2, 2]);
}
