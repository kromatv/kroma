//! What a running remux is told by the signals of its system.
//!
//! Each has a process group of its own. When the server that started it is gone,
//! however it went, the system hangs up on the paused programs of such a group
//! ([`_exit`](https://pubs.opengroup.org/onlinepubs/9799919799/functions/_exit.html)).
//! In the group of the server they would stay paused for ever.
//!
//! A pass one thread starts and waits for is tied to that thread instead, where the
//! system can: it is ended with it, paused or not.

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

    #[cfg(target_os = "linux")]
    pub fn tie(program: &mut std::process::Command) {
        use std::os::unix::process::CommandExt;
        // SAFETY: the hook runs in the child between fork and exec, and makes one
        // async-signal-safe system call that reads no memory of ours.
        unsafe { program.pre_exec(end_with_the_parent) };
    }

    #[cfg(target_os = "linux")]
    pub fn end_with_the_parent() -> std::io::Result<()> {
        // SAFETY: prctl takes two integers here and reads no memory of ours.
        unsafe { libc::prctl(libc::PR_SET_PDEATHSIG, libc::SIGKILL) };
        Ok(())
    }

    #[cfg(not(target_os = "linux"))]
    pub const fn tie(_program: &mut std::process::Command) {}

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

    pub const fn tie(_program: &mut std::process::Command) {}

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

pub(super) use signals::{apart, end};
pub(crate) use signals::{pause, resume, tie};

#[cfg(all(test, target_os = "linux"))]
mod tests;
