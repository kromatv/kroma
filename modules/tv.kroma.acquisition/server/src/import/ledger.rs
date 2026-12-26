use std::time::Duration;

use anyhow::Result;

use kroma::host::HostStorage;
use kroma::primitives::now_ms;

use super::content::NoVideo;
use super::save_path::FilesGone;
use crate::points::torrents::{Imported, StatusChange};

pub(super) const BUSY_BACKOFF: [Duration; 7] = [
    Duration::from_millis(250),
    Duration::from_millis(500),
    Duration::from_secs(1),
    Duration::from_secs(2),
    Duration::from_secs(4),
    Duration::from_secs(8),
    Duration::from_secs(16),
];

pub(super) fn until_it_lands<T>(
    backoff: &[Duration],
    what: &str,
    mut write: impl FnMut() -> Result<T>,
) -> Result<T> {
    let mut waits = backoff.iter();
    loop {
        match write() {
            Ok(done) => return Ok(done),
            Err(e) => match waits.next() {
                Some(wait) => {
                    tracing::debug!(error = %format!("{e:#}"), retry_in = ?wait, "{what} failed, retrying");
                    std::thread::sleep(*wait);
                }
                None => {
                    tracing::warn!(error = %format!("{e:#}"), "{what} failed for good");
                    return Err(e);
                }
            },
        }
    }
}

pub(super) fn fail<S: HostStorage>(state: &S, id: &str, error: &anyhow::Error) -> Result<()> {
    let change = StatusChange {
        id: id.to_owned(),
        status: status_after(error).to_owned(),
        error: Some(format!("import: {error:#}")),
    };
    crate::peers::downloads::set_status(state, &change)?;
    Ok(())
}

pub(super) fn mark_imported<S: HostStorage>(state: &S, id: &str, paths: &[String]) -> Result<()> {
    until_it_lands(&BUSY_BACKOFF, "mark imported", || {
        let imported = Imported {
            id: id.to_owned(),
            paths: paths.to_vec(),
            now_ms: now_ms(),
        };
        crate::peers::downloads::mark_imported(state, &imported)?;
        Ok(())
    })
}

fn status_after(error: &anyhow::Error) -> &'static str {
    if error.is::<FilesGone>() {
        "removed"
    } else if error.is::<NoVideo>() {
        "failed"
    } else {
        "completed"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_write_that_fails_a_few_times_lands_on_a_later_attempt() {
        let mut attempts = 0;

        let landed = until_it_lands(&[Duration::ZERO; 3], "write", || {
            attempts += 1;
            if attempts < 3 {
                anyhow::bail!("database is locked");
            }
            Ok(attempts)
        });

        assert_eq!(landed.unwrap(), 3);
    }

    #[test]
    fn a_write_that_never_lands_gives_up_after_the_last_wait() {
        let mut attempts = 0;

        let landed: Result<()> = until_it_lands(&[Duration::ZERO; 2], "write", || {
            attempts += 1;
            anyhow::bail!("database is locked")
        });

        assert!(landed.is_err());
        assert_eq!(attempts, 3);
    }
}
