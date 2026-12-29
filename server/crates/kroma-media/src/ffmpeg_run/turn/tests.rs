use std::cell::Cell;
use std::process::{Command, Stdio};

use super::*;
use crate::ffmpeg_run::run_between_rests;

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
