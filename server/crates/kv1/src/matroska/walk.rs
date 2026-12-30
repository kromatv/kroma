use std::io;

use super::blocks::{BLOCK_GROUP, Block, Blocks, CLUSTER, LEANS_ON, SIMPLE_BLOCK, TIMESTAMP};
use super::ebml::{Element, child, element};
use super::reads::{NEAR, Reads};
use crate::bytes::{believed, number};

const WINDOW: u64 = 4 << 10;
const HEAD: usize = 64;

/// A block and where it sits, group and all.
pub(super) struct Step {
    pub(super) at: u64,
    pub(super) len: usize,
    pub(super) track: u64,
    pub(super) time: i64,
    /// Where its cluster begins.
    pub(super) cluster: u64,
    is_key: bool,
    rest_of_group: Option<usize>,
}

/// Goes from one block to the next by their heads alone.
pub(super) struct Walk<'a> {
    reads: &'a Reads,
    at: u64,
    base: i64,
    cluster: u64,
    ends: Option<u64>,
    from: u64,
    window: Vec<u8>,
    asked_up_to: u64,
}

impl<'a> Walk<'a> {
    /// `at` is where a cluster begins.
    pub(super) fn new(reads: &'a Reads, at: u64) -> Self {
        Self {
            reads,
            at,
            base: 0,
            cluster: at,
            ends: None,
            from: at,
            window: Vec::new(),
            asked_up_to: at + WINDOW,
        }
    }

    fn head(&mut self) -> io::Result<&[u8]> {
        let start = |walk: &Self| usize::try_from(walk.at - walk.from).unwrap_or(usize::MAX);
        if self.window.len() < start(self).saturating_add(HEAD) {
            let is_near = self.at - self.from <= NEAR;
            if is_near && self.at + WINDOW > self.asked_up_to {
                self.asked_up_to = self.reads.ahead(self.at);
            }
            self.reads.over(&mut self.window, (self.at, WINDOW))?;
            self.from = self.at;
        }
        Ok(self.window.get(start(self)..).unwrap_or_default())
    }

    pub(super) fn next(&mut self) -> io::Result<Option<Step>> {
        while self.at < self.reads.len {
            let head = self.head()?;
            let Some(found) = element(head, 0) else { break };
            let time = head
                .get(found.body..found.end().min(head.len()))
                .map(number);
            let block = [BLOCK_GROUP, SIMPLE_BLOCK]
                .contains(&found.id)
                .then(|| Blocks::new(head).next());
            let step = block.flatten().map(|block| self.step(found, &block));
            if !self.go_past(found) {
                break;
            }
            if found.id == TIMESTAMP {
                self.base = believed(time.unwrap_or(0).cast_signed());
            }
            if step.is_some() {
                return Ok(step);
            }
        }
        Ok(None)
    }

    fn step(&self, found: Element, block: &Block) -> Step {
        Step {
            at: self.at,
            len: found.end(),
            track: block.track,
            time: self.base + block.time,
            cluster: self.cluster,
            is_key: block.is_key,
            rest_of_group: (found.id == BLOCK_GROUP).then_some(block.end),
        }
    }

    // A cluster is gone into, and one that does not say where it ends ends where
    // the next begins.
    fn go_past(&mut self, found: Element) -> bool {
        let end = found.len.map(|_| found.end());
        let by = if found.id == CLUSTER {
            self.cluster = self.at;
            self.ends = end.map(|end| self.at + end as u64);
            Some(found.body)
        } else {
            end
        };
        self.at += by.unwrap_or(0) as u64;
        by.is_some()
    }

    /// Whether nothing before the block `step` came to is needed for it.
    pub(super) fn is_key(&self, step: &Step) -> io::Result<bool> {
        let Some(rest) = step.rest_of_group else {
            return Ok(step.is_key);
        };
        let after = self
            .reads
            .exactly(step.at + rest as u64, step.len.saturating_sub(rest))?;
        Ok(child(&after, LEANS_ON).is_none())
    }

    /// Goes to the next cluster, where the one it is in says where it ends.
    pub(super) fn leave_cluster(&mut self) {
        self.at = self.ends.unwrap_or(self.at).max(self.at);
    }
}
