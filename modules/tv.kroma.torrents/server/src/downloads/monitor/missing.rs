//! The downloads their client has stopped listing. A client can drop a job from
//! its lists while it still works on it, so one is given up on only once enough
//! polls in a row have not found it.

use std::collections::HashMap;
use std::time::Duration;

use crate::db::DownloadRow;

use super::ACTIVE_TICK;

const GONE_AFTER: Duration = Duration::from_secs(120);

pub(super) const POLLS_UNTIL_GONE: u32 = (GONE_AFTER.as_secs() / ACTIVE_TICK.as_secs()) as u32;

#[derive(Default)]
pub(in crate::downloads) struct Missing(HashMap<String, u32>);

impl Missing {
    pub(super) fn is_gone(&mut self, row: &DownloadRow) -> bool {
        let Self(polls) = self;
        let missed = polls.get(&row.id).copied().unwrap_or_default() + 1;
        if missed >= POLLS_UNTIL_GONE {
            polls.remove(&row.id);
            return true;
        }
        polls.insert(row.id.clone(), missed);
        false
    }

    pub(super) fn found(&mut self, row: &DownloadRow) {
        let Self(polls) = self;
        polls.remove(&row.id);
    }

    pub(super) fn keep_only(&mut self, rows: &[DownloadRow]) {
        let Self(polls) = self;
        polls.retain(|id, _| rows.iter().any(|row| row.id == *id));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::test_support::download;

    #[test]
    fn a_download_no_longer_active_is_not_counted_any_more() {
        let row = download("d1", "downloading", 1);
        let mut missing = Missing::default();
        missing.is_gone(&row);

        missing.keep_only(std::slice::from_ref(&row));
        assert_eq!(missing.0["d1"], 1);

        missing.keep_only(&[]);
        assert!(missing.0.is_empty());
    }

    #[test]
    fn a_download_given_up_on_and_retried_starts_a_new_wait() {
        let row = download("d1", "downloading", 1);
        let mut missing = Missing::default();

        let first: Vec<bool> = (0..POLLS_UNTIL_GONE).map(|_| missing.is_gone(&row)).collect();
        let retried = missing.is_gone(&row);

        assert_eq!(first.iter().filter(|gone| **gone).count(), 1);
        assert_eq!(first.last(), Some(&true));
        assert!(!retried);
    }
}
