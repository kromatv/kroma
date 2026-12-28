//! What a running remux is told by the signals of its system.
//!
//! Each has a process group of its own. When the server that started it is gone,
//! however it went, the system hangs up on the paused programs of such a group
//! ([`_exit`](https://pubs.opengroup.org/onlinepubs/9799919799/functions/_exit.html)).
//! In the group of the server they would stay paused for ever.

#[cfg(unix)]
mod signals {
    use tokio::process::Command;

    pub fn apart(program: &mut Command) -> &mut Command {
        program.process_group(0)
    }

    pub fn pause(pid: u32) -> bool {
        signal(pid, libc::SIGSTOP)
    }

    pub fn resume(pid: u32) -> bool {
        signal(pid, libc::SIGCONT)
    }

    pub fn end(pid: u32) -> bool {
        signal(pid, libc::SIGKILL)
    }

    fn signal(pid: u32, signal: libc::c_int) -> bool {
        // SAFETY: kill takes two integers and reads no memory of ours.
        libc::pid_t::try_from(pid).is_ok_and(|pid| unsafe { libc::kill(pid, signal) == 0 })
    }
}

#[cfg(not(unix))]
mod signals {
    use tokio::process::Command;

    pub const fn apart(program: &mut Command) -> &mut Command {
        program
    }

    pub const fn pause(_pid: u32) -> bool {
        false
    }

    pub const fn resume(_pid: u32) -> bool {
        false
    }

    pub const fn end(_pid: u32) -> bool {
        false
    }
}

pub(super) use signals::{apart, end, pause, resume};
