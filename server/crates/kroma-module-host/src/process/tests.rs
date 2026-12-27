use std::time::Instant;

use super::*;

const LONG_ENOUGH: Duration = Duration::from_secs(20);

fn shell(script: &str) -> Command {
    Command::new("sh").args(["-c", script])
}

fn finished(script: &str) -> Child {
    let child = shell(script).spawn().unwrap();
    child.wait_for(LONG_ENOUGH).unwrap().unwrap();
    child
}

#[test]
fn a_command_asks_for_exactly_what_it_was_given() {
    let command = Command::new("ffmpeg")
        .arg("-v")
        .args(["error", "-nostdin"])
        .env("LANG", "C")
        .current_dir("/data");

    assert_eq!(
        *command.spec(),
        CommandSpec {
            program: "ffmpeg".to_string(),
            args: ["-v", "error", "-nostdin"].map(str::to_string).to_vec(),
            env: vec![("LANG".to_string(), "C".to_string())],
            cwd: Some("/data".to_string()),
        }
    );
}

#[test]
fn a_program_that_ended_gives_its_code_and_both_its_streams() {
    let output = shell("printf out; printf err >&2; exit 3")
        .output(LONG_ENOUGH)
        .unwrap();

    assert_eq!(
        output,
        Output {
            code: 3,
            stdout: b"out".to_vec(),
            stderr: b"err".to_vec(),
        }
    );
}

#[test]
fn a_program_that_closed_its_streams_is_told_ended_at_once() {
    let started = Instant::now();

    finished("printf out");

    assert!(
        started.elapsed() < Duration::from_millis(400),
        "{:?}",
        started.elapsed()
    );
}

#[test]
fn what_a_program_left_behind_still_writes_is_read_before_its_exit_is_told() {
    let output = shell("(sleep 0.1; printf late) &")
        .output(LONG_ENOUGH)
        .unwrap();

    assert_eq!(output.stdout, b"late");
}

#[test]
fn a_program_runs_in_the_folder_and_with_the_variables_it_was_given() {
    let dir = kroma_testing::temp_dir("process-cwd");
    std::fs::write(dir.path().join("here"), "").unwrap();

    let output = shell("printf '%s ' \"$GREETING\" *")
        .env("GREETING", "hello")
        .current_dir(dir.path().to_str().unwrap())
        .output(LONG_ENOUGH)
        .unwrap();

    assert_eq!(output.stdout, b"hello here ");
}

#[test]
fn a_program_that_runs_past_its_time_is_an_error_that_names_it() {
    let refused = Command::new("sleep")
        .arg("60")
        .output(Duration::from_millis(20))
        .unwrap_err();

    assert_eq!(refused, "sleep ran past 20ms");
}

#[test]
fn a_program_still_running_has_no_exit_code_until_it_is_stopped() {
    let stops: [fn(&Child); 2] = [Child::kill, Child::terminate];

    for stop in stops {
        let child = Command::new("sleep").arg("60").spawn().unwrap();
        let running = child.try_wait().unwrap();
        stop(&child);
        let stopped = child.wait_for(LONG_ENOUGH).unwrap();

        assert_eq!(running, None);
        assert_eq!(stopped, Some(-1));
    }
}

#[test]
fn what_a_program_wrote_is_read_once_and_no_more_than_asked_for() {
    let child = finished("printf abcdef; printf xyz >&2");

    let first = child.read_stdout(4);
    let rest = child.read_stdout(READ_ALL);
    let nothing = child.read_stdout(READ_ALL);
    let errors = child.read_stderr(READ_ALL);

    assert_eq!(first, b"abcd");
    assert_eq!(rest, b"ef");
    assert!(nothing.is_empty());
    assert_eq!(errors, b"xyz");
}

#[tokio::test]
async fn a_task_waits_for_a_program_to_end() {
    let child = shell("sleep 0.2; exit 4").spawn().unwrap();

    let code = child.wait().await.unwrap();

    assert_eq!(code, 4);
}

#[test]
fn each_program_started_has_an_id_of_its_own() {
    let first = finished("exit 0");
    let second = finished("exit 0");

    assert_ne!(first.id(), second.id());
}

#[test]
fn a_program_that_is_not_there_is_an_error_that_names_it() {
    let refused = Command::new("kroma-no-such-program").spawn().unwrap_err();

    assert!(
        refused.starts_with("spawn kroma-no-such-program: "),
        "{refused}"
    );
}

#[test]
fn a_child_nobody_started_has_nothing_to_wait_for_or_to_read() {
    let stranger = Child { id: u64::MAX };

    stranger.kill();

    assert_eq!(stranger.try_wait().unwrap_err(), "no such child");
    assert!(stranger.read_stdout(READ_ALL).is_empty());
    assert!(stranger.read_stderr(READ_ALL).is_empty());
}

#[test]
fn a_test_finds_its_programs_where_the_machine_keeps_them() {
    assert_eq!(ensure("sh"), Ok(()));
}
