//! Every few minutes the database file is read through once, so the pages a
//! request maps are still in the kernel's cache after other programs on the
//! machine streamed gigabytes of media through it.

use std::fs::File;
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::time::Duration;

const EVERY: Duration = Duration::from_secs(300);
const CHUNK: usize = 1024 * 1024;

/// Reads `path` through on a timer for as long as the server runs, the first
/// time one period after boot, up to the bytes each connection maps.
pub fn spawn(path: PathBuf) {
    let first = tokio::time::Instant::now() + EVERY;
    tokio::spawn(async move {
        let mut every = tokio::time::interval_at(first, EVERY);
        loop {
            every.tick().await;
            let path = path.clone();
            let pass = move || kroma_perf::job("database.warm", || warm(&path));
            let _ = tokio::task::spawn_blocking(pass).await;
        }
    });
}

fn warm(path: &Path) {
    if let Err(error) = read_through(path, crate::db::MAPPED_BYTES) {
        tracing::debug!(%error, path = %path.display(), "the database could not be read through");
    }
}

fn read_through(path: &Path, limit: u64) -> io::Result<u64> {
    let mut file = File::open(path)?.take(limit);
    let mut chunk = vec![0; CHUNK];
    let mut read = 0;
    loop {
        match file.read(&mut chunk)? {
            0 => return Ok(read),
            n => read += n as u64,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn file_of(bytes: usize) -> tempfile::NamedTempFile {
        let file = tempfile::NamedTempFile::new().unwrap();
        std::fs::write(file.path(), vec![7u8; bytes]).unwrap();
        file
    }

    #[test]
    fn a_pass_reads_the_whole_file_in_chunks() {
        let file = file_of(CHUNK * 2 + 10);

        let read = read_through(file.path(), u64::MAX).unwrap();

        assert_eq!(read, (CHUNK * 2 + 10) as u64);
    }

    #[test]
    fn a_pass_stops_at_the_mapped_window() {
        let file = file_of(CHUNK + 10);

        let read = read_through(file.path(), 100).unwrap();

        assert_eq!(read, 100);
    }

    #[test]
    fn a_missing_file_is_an_error_and_not_a_panic() {
        let dir = tempfile::tempdir().unwrap();

        let read = read_through(&dir.path().join("kroma.db"), u64::MAX);

        assert!(read.is_err());
    }

    fn passes() -> usize {
        kroma_perf::profiler()
            .export(kroma_perf::Window::Hour, serde_json::json!({}))
            .matches("database.warm")
            .count()
    }

    async fn a_pass_shows() -> bool {
        for _ in 0..200 {
            if passes() > 0 {
                return true;
            }
            tokio::task::yield_now().await;
            std::thread::sleep(Duration::from_millis(10));
        }
        false
    }

    #[tokio::test(start_paused = true)]
    async fn the_first_pass_waits_one_period_and_reports_as_a_job() {
        let _serial = crate::api::it_performance::SERIAL.lock().await;
        let file = file_of(10);

        spawn(file.path().to_path_buf());
        tokio::time::advance(EVERY - Duration::from_secs(1)).await;
        let early = passes();
        tokio::time::advance(Duration::from_secs(2)).await;

        assert_eq!(early, 0);
        assert!(a_pass_shows().await);
    }
}
