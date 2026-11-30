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
        if let Some(before) = self.before {
            set(before);
        }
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
