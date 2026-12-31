use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Instant;

use kv1::{Film, Wanted};

use super::*;
use crate::offline::tests::shrunk::film;

/// How long a part waits to be written after so many `bytes` while someone watches, called
/// off after two seconds.
fn waits(bytes: u64, interest: &Interest) -> Duration {
    let dir = kroma_testing::temp_dir("offline-shrunk-written");
    let input = film(dir.path(), "film.mkv", ("bframes=2", "ac3"));
    let opened = Film::open(&input, &[(0, Wanted::Kept)]).expect("a film read here");
    let whole = Whole::smaller(opened, Vec::new()).expect("a film made smaller here");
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
