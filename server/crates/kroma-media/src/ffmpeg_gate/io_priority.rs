use std::thread::{self, ThreadId};

#[cfg(target_os = "linux")]
type Priority = libc::c_long;
#[cfg(not(target_os = "linux"))]
type Priority = i64;

pub(super) struct Lowered {
    thread: ThreadId,
    before: Option<Priority>,
}

impl Lowered {
    pub(super) fn now() -> Self {
        Self {
            thread: thread::current().id(),
            before: lower(),
        }
    }
}

impl Drop for Lowered {
    fn drop(&mut self) {
        if thread::current().id() != self.thread {
            return;
        }
        let _ = self.before.map(set);
    }
}

#[cfg(target_os = "linux")]
const WHO_THREAD: libc::c_long = 1;
#[cfg(target_os = "linux")]
const THIS_THREAD: libc::c_long = 0;
#[cfg(target_os = "linux")]
const LOWEST_BEST_EFFORT: Priority = (2 << 13) | 7;

#[cfg(target_os = "linux")]
fn current() -> Option<Priority> {
    // SAFETY: ioprio_get takes two integers and reads no memory of ours.
    let found = unsafe { libc::syscall(libc::SYS_ioprio_get, WHO_THREAD, THIS_THREAD) };
    (found >= 0).then_some(found)
}

#[cfg(target_os = "linux")]
fn set(priority: Priority) -> bool {
    // SAFETY: ioprio_set takes three integers and reads no memory of ours.
    unsafe { libc::syscall(libc::SYS_ioprio_set, WHO_THREAD, THIS_THREAD, priority) == 0 }
}

#[cfg(target_os = "linux")]
fn lower() -> Option<Priority> {
    let before = current()?;
    set(LOWEST_BEST_EFFORT).then_some(before)
}

#[cfg(target_os = "linux")]
const NICE: libc::c_int = 10;

#[cfg(target_os = "linux")]
pub(super) fn last_at_the_disk(cmd: &mut std::process::Command) {
    use std::os::unix::process::CommandExt;
    // SAFETY: the hook runs in the child between fork and exec, and makes one
    // async-signal-safe system call that reads no memory of ours.
    unsafe {
        cmd.pre_exec(read_last);
    }
}

#[cfg(target_os = "linux")]
fn read_last() -> std::io::Result<()> {
    set(LOWEST_BEST_EFFORT);
    Ok(())
}

#[cfg(target_os = "linux")]
pub(super) fn last_at_the_cpu(cmd: &mut std::process::Command) {
    use std::os::unix::process::CommandExt;
    // SAFETY: the hook runs in the child between fork and exec, and makes one
    // async-signal-safe system call that reads no memory of ours.
    unsafe {
        cmd.pre_exec(compute_last);
    }
}

#[cfg(target_os = "linux")]
fn compute_last() -> std::io::Result<()> {
    // SAFETY: the call takes three integers and reads no memory of ours.
    unsafe { libc::setpriority(libc::PRIO_PROCESS, 0, NICE) };
    Ok(())
}

#[cfg(target_os = "linux")]
pub(super) fn this_thread_last() {
    let _ = read_last().and_then(|()| compute_last());
}

#[cfg(not(target_os = "linux"))]
pub(super) fn this_thread_last() {}

#[cfg(not(target_os = "linux"))]
pub(super) fn last_at_the_disk(_cmd: &mut std::process::Command) {}

#[cfg(not(target_os = "linux"))]
pub(super) fn last_at_the_cpu(_cmd: &mut std::process::Command) {}

#[cfg(not(target_os = "linux"))]
fn set(_priority: Priority) -> bool {
    false
}

#[cfg(not(target_os = "linux"))]
fn lower() -> Option<Priority> {
    None
}

#[cfg(all(test, target_os = "linux"))]
mod tests {
    use super::*;

    #[test]
    fn a_thread_holding_a_pass_reads_at_the_lowest_best_effort_priority_until_it_ends() {
        let ran = thread::spawn(|| {
            let before = current();

            let lowered = Lowered::now();
            let during = current();
            drop(lowered);

            (before, during, current())
        })
        .join()
        .unwrap();

        assert_eq!(ran.1, Some(LOWEST_BEST_EFFORT));
        assert_eq!(ran.2, ran.0);
    }

    #[test]
    fn a_pass_dropped_on_another_thread_leaves_that_thread_as_it_was() {
        let lowered = thread::spawn(Lowered::now).join().unwrap();

        let after = thread::spawn(move || {
            let before = current();
            drop(lowered);
            (before, current())
        })
        .join()
        .unwrap();

        assert_eq!(after.1, after.0);
    }

    #[test]
    fn a_program_started_behind_playback_reads_last_and_yields_the_cpu() {
        let mut cmd = std::process::Command::new("sleep");
        cmd.arg("5");
        last_at_the_disk(&mut cmd);
        last_at_the_cpu(&mut cmd);

        let mut child = cmd.spawn().unwrap();
        let pid = child.id();
        let who = libc::pid_t::try_from(pid).unwrap();
        let io = unsafe { libc::syscall(libc::SYS_ioprio_get, WHO_THREAD, who) };
        let nice = unsafe { libc::getpriority(libc::PRIO_PROCESS, pid) };
        let _ = child.kill();
        let _ = child.wait();

        assert_eq!(io, LOWEST_BEST_EFFORT);
        assert_eq!(nice, NICE);
    }

    #[test]
    fn a_thread_can_come_last_at_the_disk_and_the_cpu() {
        let ran = thread::spawn(|| {
            this_thread_last();
            let nice = unsafe { libc::getpriority(libc::PRIO_PROCESS, 0) };
            (current(), nice)
        });

        assert_eq!(ran.join().unwrap(), (Some(LOWEST_BEST_EFFORT), NICE));
    }

    #[test]
    fn a_child_started_while_a_pass_is_held_inherits_its_priority() {
        let class = thread::spawn(|| {
            let _lowered = Lowered::now();
            thread::spawn(current).join().unwrap()
        })
        .join()
        .unwrap();

        assert_eq!(class, Some(LOWEST_BEST_EFFORT));
    }
}
