//! Compiling on every core, behind everything else the server computes: a
//! compile takes seconds of all of them, and somebody may be watching a film.

use rayon::ThreadPoolBuilder;

#[cfg(target_os = "linux")]
const NICE: libc::c_int = 10;

pub(crate) fn after_everything_else<T: Send>(compile: impl FnOnce() -> T + Send) -> T {
    let threads = ThreadPoolBuilder::new()
        .thread_name(|n| format!("kroma-compile-{n}"))
        .start_handler(|_| give_way())
        .build();
    match threads {
        Ok(threads) => threads.install(compile),
        Err(_) => compile(),
    }
}

#[cfg(target_os = "linux")]
fn give_way() {
    // SAFETY: the call takes three integers and reads no memory of ours. Zero is
    // the calling thread alone.
    unsafe { libc::setpriority(libc::PRIO_PROCESS, 0, NICE) };
}

#[cfg(not(target_os = "linux"))]
fn give_way() {}

#[cfg(all(test, target_os = "linux"))]
mod tests {
    use super::*;

    fn nice() -> libc::c_int {
        // SAFETY: the call takes two integers and reads no memory of ours.
        unsafe { libc::getpriority(libc::PRIO_PROCESS, 0) }
    }

    #[test]
    fn what_compiles_gives_way_to_the_thread_that_asked_for_it() {
        let before = nice();

        let (compiling, beside) = after_everything_else(|| rayon::join(nice, nice));

        assert_eq!([compiling, beside], [NICE; 2]);
        assert_eq!(nice(), before);
    }
}
