use std::ops::RangeInclusive;
use std::path::Path;
use std::time::Duration;

use tokio::time::{sleep, timeout};

use super::covered::Answer;
use super::listing::has_its_opening;
use super::naming::seg_name;
use super::session::Session;

pub(super) const FILE_WAIT: Duration = Duration::from_secs(20);
const LOOK_AGAIN: Duration = Duration::from_millis(20);

impl Session {
    // A pruned segment is never reproduced (the remux only moves forward), so it
    // is refused now instead of burning FILE_WAIT on a poll that cannot succeed.
    pub(super) async fn joined(
        &self,
        span: RangeInclusive<u64>,
        answer: Option<&Answer>,
    ) -> Option<Vec<u8>> {
        if !self.window.note(*span.start()) {
            return None;
        }
        let mut joined = Vec::new();
        for idx in span {
            let bytes = self.produced(&seg_name(idx), Some(idx)).await?;
            joined.append(&mut self.served(bytes, Some(idx), answer).await);
        }
        Some(joined)
    }

    pub(super) async fn produced(&self, name: &str, idx: Option<u64>) -> Option<Vec<u8>> {
        let path = self.dir.join(name);
        timeout(FILE_WAIT, self.once_written(&path, idx))
            .await
            .ok()?
    }

    // A reap during the wait can delete what this poll is waiting for.
    async fn once_written(&self, path: &Path, idx: Option<u64>) -> Option<Vec<u8>> {
        loop {
            if let Ok(bytes) = tokio::fs::read(path).await {
                return Some(bytes);
            }
            if idx.is_some_and(|idx| self.window.is_pruned(idx)) {
                return None;
            }
            sleep(LOOK_AGAIN).await;
        }
    }

    pub(super) async fn opening(&self) -> Option<String> {
        let path = self.dir.join("index.m3u8");
        match timeout(FILE_WAIT, self.once_opened(&path)).await {
            Ok(written) => Some(written),
            Err(_) => tokio::fs::read_to_string(&path).await.ok(),
        }
    }

    async fn once_opened(&self, path: &Path) -> String {
        loop {
            let finished = self.finished().await;
            match tokio::fs::read_to_string(path).await {
                Ok(written) if finished || has_its_opening(&written) => return written,
                _ => sleep(LOOK_AGAIN).await,
            }
        }
    }
}

#[cfg(test)]
mod tests;
