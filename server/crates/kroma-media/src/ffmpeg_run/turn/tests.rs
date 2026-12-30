use std::cell::Cell;
use std::process::{Command, Stdio};

use super::*;
use crate::ffmpeg_run::{run_aside, run_between_rests};

const MOMENT: Duration = Duration::from_millis(600);

fn terms(stop: &dyn Fn() -> bool) -> Terms<'_> {
    Terms {
        within: Duration::from_secs(20),
        need: Footprint::LIGHT,
        stop,
    }
}

fn sleeping(seconds: &str) -> Command {
    let mut cmd = Command::new("sleep");
    cmd.arg(seconds).stdin(Stdio::null());
    cmd
}

#[test]
fn a_pass_stands_still_for_as_long_as_it_is_asked_and_that_time_is_not_its_own() {
    let begun = Instant::now();
    let rest = || (MOMENT / 2..MOMENT * 2).contains(&begun.elapsed());

    let took = run_between_rests(sleeping("1"), &terms(&|| false), &rest).unwrap();

    assert!(begun.elapsed() >= MOMENT * 2, "{:?}", begun.elapsed());
    assert!(
        took + MOMENT < begun.elapsed(),
        "{took:?} of {:?}",
        begun.elapsed()
    );
}

#[test]
fn a_pass_asked_to_rest_from_the_start_is_not_begun() {
    let looks = Cell::new(0);
    let stop = || {
        looks.set(looks.get() + 1);
        looks.get() > 2
    };

    let ran = run_between_rests(Command::new("/nowhere/ffmpeg"), &terms(&stop), &|| true);

    assert_eq!(ran, Err(Broken::Cancelled));
}

#[test]
fn a_pass_called_off_while_it_stands_still_ends() {
    let begun = Instant::now();
    let rest = || begun.elapsed() > MOMENT / 2;
    let stop = || begun.elapsed() > MOMENT;

    let ran = run_between_rests(sleeping("15"), &terms(&stop), &rest);

    assert_eq!(ran, Err(Broken::Cancelled));
    assert!(begun.elapsed() < Duration::from_secs(10));
}

#[test]
fn work_nobody_waits_for_stands_still_while_somebody_waits_and_is_given_its_whole_time_after() {
    let waited_for = ffmpeg_gate::acquire_awaited(Footprint::LIGHT, &|| false);
    let begun = Instant::now();
    let done = std::thread::spawn(move || {
        std::thread::sleep(MOMENT * 3);
        drop(waited_for);
    });
    let within = Terms {
        within: MOMENT * 2,
        ..terms(&|| false)
    };

    let took = run_aside(sleeping("0.6"), &within);

    done.join().unwrap();
    assert!(took.unwrap() < MOMENT * 2);
    assert!(begun.elapsed() >= MOMENT * 4, "{:?}", begun.elapsed());
}

#[test]
fn work_nobody_waits_for_stops_where_it_is_once_somebody_waits() {
    let begun = Instant::now();
    let asked = std::thread::spawn(|| {
        std::thread::sleep(MOMENT / 2);
        let waited_for = ffmpeg_gate::acquire_awaited(Footprint::LIGHT, &|| false);
        std::thread::sleep(MOMENT * 3);
        drop(waited_for);
    });

    let took = run_aside(sleeping("1"), &terms(&|| false)).unwrap();

    asked.join().unwrap();
    assert!(took + MOMENT * 2 < begun.elapsed(), "{took:?} of {:?}", begun.elapsed());
}
