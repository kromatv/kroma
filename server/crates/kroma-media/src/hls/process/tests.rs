use std::io;
use std::os::fd::AsRawFd;
use std::os::unix::process::ExitStatusExt;
use std::process::Command;

use super::signals::{end_with_the_parent, keep_open};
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

#[test]
fn a_pipe_kept_open_is_still_there_for_the_program_that_follows() {
    let (pipe, _written) = io::pipe().unwrap();
    // SAFETY: fcntl takes two integers here and reads no memory of ours.
    let flags = || unsafe { libc::fcntl(pipe.as_raw_fd(), libc::F_GETFD) };
    let before = flags();

    keep_open(&pipe).unwrap();

    assert_eq!((before, flags()), (libc::FD_CLOEXEC, 0));
}
