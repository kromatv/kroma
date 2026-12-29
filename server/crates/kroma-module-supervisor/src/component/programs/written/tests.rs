use std::fs::File;
use std::os::fd::AsRawFd;
use std::path::Path;
use std::process::{Child, Command};
use std::time::Instant;

use kroma_testing::TempDir;

use super::*;

const DOWNLOADS: &str = "exec 3>film.part && head -c 262144 /dev/zero >&3 && sync film.part \
                         && touch written && exec sleep 30";
const AT_ONCE: u64 = 1;
const NEVER: u64 = u64::MAX;
const LONGEST: Duration = Duration::from_secs(10);

struct Downloading {
    dir: TempDir,
    program: Child,
    began: SystemTime,
}

impl Downloading {
    fn start(name: &str) -> Self {
        let dir = kroma_testing::temp_dir(name);
        let began = SystemTime::now() - Duration::from_secs(1);
        let program = Command::new("sh")
            .args(["-c", DOWNLOADS])
            .current_dir(dir.path())
            .spawn()
            .unwrap();
        let downloading = Self { dir, program, began };
        assert!(in_time(|| downloading.dir.path().join("written").exists()));
        downloading
    }

    fn film(&self) -> PathBuf {
        self.dir.path().join("film.part")
    }

    fn writer(&self, release_after: u64) -> Writer {
        Writer { since: self.began, ..Writer::of(self.program.id(), release_after) }
    }

    fn is_on_a_disk(&self) -> bool {
        let probe = self.dir.path().join("probe");
        std::fs::copy(self.film(), &probe).unwrap();
        File::open(&probe).unwrap().sync_all().unwrap();
        release_read(&probe);
        in_memory(&self.film()) && !in_memory(&probe)
    }

    fn end(&mut self) {
        let _ = self.program.kill();
        let _ = self.program.wait();
    }
}

impl Drop for Downloading {
    fn drop(&mut self) {
        self.end();
    }
}

fn in_time(done: impl Fn() -> bool) -> bool {
    let began = Instant::now();
    while !done() && began.elapsed() < LONGEST {
        std::thread::sleep(Duration::from_millis(5));
    }
    done()
}

fn in_memory(path: &Path) -> bool {
    let file = File::open(path).unwrap();
    let mut byte = [0_u8];
    let into = libc::iovec { iov_base: byte.as_mut_ptr().cast(), iov_len: 1 };
    // SAFETY: `into` names the one byte `byte` holds, and both outlive the call.
    let read = unsafe { libc::preadv2(file.as_raw_fd(), &raw const into, 1, 0, libc::RWF_NOWAIT) };
    read == 1
}

#[test]
fn what_a_program_wrote_leaves_the_memory_once_it_has_written_enough() {
    let downloading = Downloading::start("written-leaves");
    let on_a_disk = downloading.is_on_a_disk();
    let enough = written(downloading.program.id()).unwrap();

    let followed = downloading.writer(enough).release();

    assert!(followed.is_some());
    assert!(!on_a_disk || !in_memory(&downloading.film()));
}

#[test]
fn a_program_that_has_written_little_keeps_its_files_in_memory() {
    let downloading = Downloading::start("written-little");
    let on_a_disk = downloading.is_on_a_disk();

    let followed = downloading.writer(NEVER).release();

    assert!(followed.is_some());
    assert!(!on_a_disk || in_memory(&downloading.film()));
}

#[test]
fn nothing_more_is_released_until_the_program_has_written_as_much_again() {
    let downloading = Downloading::start("written-again");
    let on_a_disk = downloading.is_on_a_disk();
    let mut writer = downloading.writer(AT_ONCE);
    writer.release();
    std::fs::read(downloading.film()).unwrap();
    writer.since = downloading.began;

    writer.release();

    assert!(!on_a_disk || in_memory(&downloading.film()));
}

#[test]
fn a_file_the_program_has_not_written_since_the_time_before_stays_in_memory() {
    let downloading = Downloading::start("written-before");
    let on_a_disk = downloading.is_on_a_disk();
    let mut writer = downloading.writer(AT_ONCE);
    writer.release();
    std::fs::read(downloading.film()).unwrap();
    writer.released_at = 0;

    writer.release();

    assert!(!on_a_disk || in_memory(&downloading.film()));
}

#[test]
fn a_program_that_has_gone_is_followed_no_longer() {
    let mut downloading = Downloading::start("written-gone");
    let mut writer = downloading.writer(AT_ONCE);
    downloading.end();

    let followed = writer.release();

    assert!(followed.is_none());
}

#[test]
fn a_program_is_followed_for_as_long_as_its_guard_is_held() {
    let downloading = Downloading::start("written-guard");
    let on_a_disk = downloading.is_on_a_disk();

    let releasing = follow(downloading.writer(AT_ONCE), Duration::from_millis(1));

    assert!(!on_a_disk || in_time(|| !in_memory(&downloading.film())));
    drop(releasing);
}
