use std::io::Write;

use super::*;

#[test]
fn a_pass_is_asked_after_less_often_the_longer_it_lasts_and_ten_times_a_second_at_least() {
    let waits = [2, 40, 64, 100].map(|wait| longer(Duration::from_millis(wait)).as_millis());

    assert_eq!(waits, [4, 80, 100, 100]);
}

#[test]
fn a_pass_that_used_all_the_time_it_was_given_is_called_off() {
    let within = Duration::from_secs(5);
    let terms = Terms {
        within,
        need: Footprint::LIGHT,
        stop: &|| false,
    };

    assert_eq!(called_off(&terms, Duration::from_millis(4_999)), None);
    let late = called_off(&terms, within).unwrap();
    assert_eq!(late, Broken::TimedOut(within));
    assert_eq!(late.to_string(), "timed out after 5s");
}

fn shell(script: &str) -> Command {
    let mut cmd = Command::new("sh");
    cmd.args(["-c", script]);
    cmd
}

#[test]
fn a_pass_that_is_read_hands_over_its_output_and_what_it_said_beside_it() {
    let script = "printf '\\001\\377'; printf 'I: -23 LUFS \\377' >&2";

    let written = run_read(
        shell(script),
        &Terms::unhurried(Footprint::LIGHT, &|| false),
    );

    let written = written.unwrap();
    assert_eq!(written.output, [1, 255]);
    assert_eq!(written.said, "I: -23 LUFS \u{fffd}");
}

#[test]
fn a_pass_that_is_read_ends_when_it_is_called_off_and_fails_with_what_it_said() {
    let begun = Instant::now();
    let stop = || begun.elapsed() > Duration::from_millis(300);
    let mut long = Command::new("sleep");
    long.arg("15");

    let called_off = run_read(long, &Terms::unhurried(Footprint::LIGHT, &stop));
    let took = begun.elapsed();
    let failed = run_read(
        shell("echo no such track >&2; exit 3"),
        &Terms::unhurried(Footprint::LIGHT, &|| false),
    );

    assert_eq!(called_off.unwrap_err(), Broken::Cancelled);
    assert!(took < Duration::from_secs(10), "{took:?}");
    assert_eq!(failed.unwrap_err().to_string(), "exit 3 (no such track)");
}

#[test]
fn a_pass_that_cannot_start_or_fails_without_a_word_still_says_why() {
    let run = |program: &str| run_capturing(Command::new(program), Duration::from_secs(5));

    let absent = run("/nowhere/ffmpeg").unwrap_err();

    assert!(absent.starts_with("could not start ffmpeg"), "{absent}");
    assert_eq!(run("false").unwrap_err(), "exit 1");
}

#[test]
fn a_pass_that_is_fed_and_read_hands_over_what_it_makes_of_it() {
    let feed = |mut to: ChildStdin| to.write_all(b"film").unwrap();
    let terms = Terms::unhurried(Footprint::LIGHT, &|| false);

    let made = run_through(shell("tr a-z A-Z; echo done >&2"), &terms, feed);
    let deaf = run_through(shell("exit 3"), &terms, drop);

    let made = made.unwrap();
    assert_eq!((&made.output[..], &made.said[..]), (&b"FILM"[..], "done\n"));
    assert_eq!(deaf.unwrap_err().to_string(), "exit 3");
}

#[test]
fn an_output_too_long_to_be_held_is_heard_as_it_comes() {
    let terms = Terms::unhurried(Footprint::LIGHT, &|| false);
    let count = |mut heard: ChildStdout| std::io::copy(&mut heard, &mut std::io::sink()).unwrap();

    let heard = run_heard(shell("head -c 300000 /dev/zero"), &terms, count);
    let failed = run_heard(shell("printf film; exit 3"), &terms, count);
    let called_off = run_heard(
        shell("exec sleep 60"),
        &Terms::unhurried(Footprint::LIGHT, &|| true),
        count,
    );

    assert_eq!(heard.unwrap(), 300_000);
    assert_eq!(failed.unwrap_err().to_string(), "exit 3");
    assert_eq!(called_off.unwrap_err(), Broken::Cancelled);
}
