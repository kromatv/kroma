//! Starting a program whose file was written a moment ago.

use std::io::{ErrorKind, Result};
use std::process::{Child, Command};
use std::time::Duration;

const TRY_AGAIN: Duration = Duration::from_millis(20);
const MAX_BUSY: usize = 10;

/// Starts `command`, and tries again for a moment while its file is busy: a
/// program just written may still be open for writing in a child another thread
/// has forked, and the kernel refuses to run it until that one is gone.
pub fn start(command: &mut Command) -> Result<Child> {
    for wait in [TRY_AGAIN; MAX_BUSY] {
        match command.spawn() {
            Err(error) if error.kind() == ErrorKind::ExecutableFileBusy => {
                std::thread::sleep(wait);
            }
            spawned => return spawned,
        }
    }
    command.spawn()
}

#[cfg(all(test, unix))]
mod tests {
    use std::fs::{File, Permissions};
    use std::os::unix::fs::PermissionsExt;
    use std::path::{Path, PathBuf};

    use super::*;

    fn still_being_written(dir: &Path) -> (PathBuf, File) {
        let path = dir.join("helper");
        std::fs::write(&path, "#!/bin/sh\nexit 7\n").unwrap();
        std::fs::set_permissions(&path, Permissions::from_mode(0o755)).unwrap();
        let writer = File::options().append(true).open(&path).unwrap();
        (path, writer)
    }

    #[test]
    fn a_program_still_open_for_writing_starts_once_it_is_closed() {
        let dir = kroma_testing::temp_dir("busy-program");
        let (path, writer) = still_being_written(dir.path());
        let closing = std::thread::spawn(move || {
            std::thread::sleep(TRY_AGAIN * 2);
            drop(writer);
        });

        let mut started = start(&mut Command::new(&path)).unwrap();

        assert_eq!(started.wait().unwrap().code(), Some(7));
        closing.join().unwrap();
    }

    #[test]
    fn a_program_whose_file_stays_open_for_writing_is_given_up_on() {
        let dir = kroma_testing::temp_dir("busy-program-kept");
        let (path, _writer) = still_being_written(dir.path());

        let started = start(&mut Command::new(&path));

        assert_eq!(started.unwrap_err().kind(), ErrorKind::ExecutableFileBusy);
    }

    #[test]
    fn a_program_that_is_not_there_fails_at_once() {
        let missing = start(&mut Command::new("/nowhere/helper"));

        assert_eq!(missing.unwrap_err().kind(), ErrorKind::NotFound);
    }
}
