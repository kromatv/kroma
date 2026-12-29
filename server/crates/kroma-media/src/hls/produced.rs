use std::ops::RangeInclusive;
use std::time::Duration;

use tokio::time::{sleep, timeout};

use super::covered::Answer;
use super::listing::{Detail, has_its_opening, has_its_stock};
use super::naming::seg_name;
use super::prelude::{Prelude, is_whole};
use super::session::Session;
use super::shelf::Shelf;

pub(super) const PLAYLIST: &str = "index.m3u8";
pub(super) const FILE_WAIT: Duration = Duration::from_secs(20);
const STOCK_WAIT: Duration = Duration::from_secs(8);
const LOOK_AGAIN: Duration = Duration::from_millis(20);

impl Session {
    pub(super) async fn segment(&self, idx: u64, answer: Option<&Answer>) -> Option<Vec<u8>> {
        self.segments(idx..=idx, answer).await?.pop()
    }

    // A pruned segment is never reproduced (the remux only moves forward), so it
    // is refused now instead of burning FILE_WAIT on a poll that cannot succeed.
    pub(super) async fn segments(
        &self,
        span: RangeInclusive<u64>,
        answer: Option<&Answer>,
    ) -> Option<Vec<Vec<u8>>> {
        if !self.window.note(*span.start()) {
            return None;
        }
        let mut segments = Vec::new();
        for idx in span {
            let bytes = self.produced(&seg_name(idx), Some(idx)).await?;
            segments.push(self.carried.served(bytes, Some(idx), answer).await);
        }
        Some(segments)
    }

    pub(super) async fn produced(&self, name: &str, idx: Option<u64>) -> Option<Vec<u8>> {
        timeout(FILE_WAIT, self.once_written(name, idx))
            .await
            .ok()?
    }

    // A reap during the wait can delete what this poll is waiting for.
    async fn once_written(&self, name: &str, idx: Option<u64>) -> Option<Vec<u8>> {
        loop {
            if let Some(bytes) = self.shelf.read(name).await {
                return Some(bytes);
            }
            let is_gone = idx.is_some_and(|idx| self.window.is_pruned(idx));
            if is_gone || self.child.is_none() {
                return None;
            }
            sleep(LOOK_AGAIN).await;
        }
    }

    /// The playlist ffmpeg has written, once it holds what `detail` lists of a
    /// film taken up at `anchor`.
    pub(super) async fn written(&self, detail: Detail, anchor: f64) -> Option<String> {
        match detail {
            Detail::Stocked => self.stocked(anchor).await,
            Detail::Pieces => self.opening().await,
            Detail::Parts | Detail::Begun => match self.prelude().await {
                Some(prelude) if detail == Detail::Begun => Some(self.begun(prelude).await),
                _ => self.opening().await,
            },
        }
    }

    /// The prelude once all of it is there, or `None` where there is none. What
    /// it says first it says from then on, as a playlist may never change.
    pub(super) async fn prelude(&self) -> Option<&Prelude> {
        let prelude = self.prelude.as_ref()?;
        let written = timeout(FILE_WAIT, self.once(&prelude.written.shelf, is_whole));
        prelude
            .listed
            .get_or_init(|| async { written.await.ok()?.filter(|written| is_whole(written)) })
            .await
            .as_ref()
            .map(|_| prelude)
    }

    // Before the first segment there is no more to tell than the header, which is
    // the same in both.
    async fn begun(&self, prelude: &Prelude) -> String {
        let written = self.shelf.text(PLAYLIST).await;
        let segments = written.filter(|written| written.contains("#EXTINF:"));
        segments.unwrap_or_else(|| prelude.playlist().split("#EXTINF:").take(1).collect())
    }

    pub(super) async fn opening(&self) -> Option<String> {
        match timeout(FILE_WAIT, self.once(&self.shelf, has_its_opening)).await {
            Ok(written) => written,
            Err(_) => self.shelf.text(PLAYLIST).await,
        }
    }

    async fn stocked(&self, anchor: f64) -> Option<String> {
        let skipped = (anchor - self.start.secs()).max(0.0);
        let stock = self.once(&self.shelf, |written| has_its_stock(written, skipped));
        match timeout(STOCK_WAIT, stock).await {
            Ok(written) => written,
            Err(_) => self.opening().await,
        }
    }

    // `None` where ffmpeg ended without writing it at all.
    async fn once(&self, shelf: &Shelf, is_there: impl Fn(&str) -> bool) -> Option<String> {
        loop {
            let finished = self.finished().await;
            match shelf.text(PLAYLIST).await {
                Some(written) if finished || is_there(&written) => return Some(written),
                None if finished => return None,
                _ => sleep(LOOK_AGAIN).await,
            }
        }
    }
}

#[cfg(test)]
mod tests;
