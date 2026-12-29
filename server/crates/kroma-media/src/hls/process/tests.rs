use std::os::unix::process::ExitStatusExt;
use std::process::Command;

use super::signals::end_with_the_parent;
use super::tie;

#[test]
fn a_program_tied_to_the_thread_that_started_it_is_ended_with_it() {
    let start = || {
        let mut program = Command::new("sleep");
        tie(program.arg("20"));
        program.spawn().unwrap()
    };

    let mut program = std::thread::spawn(start).join().unwrap();

    assert_eq!(program.wait().unwrap().signal(), Some(libc::SIGKILL));
}

#[test]
fn the_system_is_asked_for_a_kill_when_the_parent_ends() {
    let mut told = 0;

    end_with_the_parent().unwrap();

    // SAFETY: the system writes one integer where it is told to.
    unsafe { libc::prctl(libc::PR_GET_PDEATHSIG, &raw mut told) };
    assert_eq!(told, libc::SIGKILL);
}
