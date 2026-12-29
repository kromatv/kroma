use std::io;

use super::super::blocks::{BLOCK_GROUP, Blocks, CLUSTER, SIMPLE_BLOCK, TIMESTAMP};
use super::super::ebml::{Element, element};
use super::runs::Reads;
use crate::bytes::{believed, number};

const WINDOW: u64 = 4 << 10;
const HEAD: usize = 64;

/// A block and where it sits, group and all.
pub(super) struct Step {
    pub(super) at: u64,
    pub(super) len: usize,
    pub(super) track: u64,
    pub(super) time: i64,
}

/// Goes from one block to the next by their heads alone.
pub(super) struct Walk<'a> {
    reads: &'a Reads,
    at: u64,
    base: i64,
    from: u64,
    window: Vec<u8>,
}

impl<'a> Walk<'a> {
    /// `at` is where a cluster begins.
    pub(super) fn new(reads: &'a Reads, at: u64) -> Self {
        Self {
            reads,
            at,
            base: 0,
            from: at,
            window: Vec::new(),
        }
    }

    fn head(&mut self) -> io::Result<&[u8]> {
        let start = |walk: &Self| usize::try_from(walk.at - walk.from).unwrap_or(usize::MAX);
        if self.window.len() < start(self).saturating_add(HEAD) {
            self.window = self.reads.some(self.at, WINDOW)?;
            self.from = self.at;
        }
        Ok(self.window.get(start(self)..).unwrap_or_default())
    }

    pub(super) fn next(&mut self) -> io::Result<Option<Step>> {
        while self.at < self.reads.len {
            let base = self.base;
            let head = self.head()?;
            let Some(found) = element(head, 0) else { break };
            let time = head
                .get(found.body..found.end().min(head.len()))
                .map(number);
            let block = [BLOCK_GROUP, SIMPLE_BLOCK]
                .contains(&found.id)
                .then(|| Blocks::new(head).next());
            let at = self.at;
            if !self.go_past(found) {
                break;
            }
            if found.id == TIMESTAMP {
                self.base = believed(time.unwrap_or(0).cast_signed());
            }
            if let Some(block) = block.flatten() {
                return Ok(Some(Step {
                    at,
                    len: found.end(),
                    track: block.track,
                    time: base + block.time,
                }));
            }
        }
        Ok(None)
    }

    // A cluster is gone into, and one that does not say where it ends ends where
    // the next begins.
    fn go_past(&mut self, found: Element) -> bool {
        let by = if found.id == CLUSTER {
            Some(found.body)
        } else {
            found.len.map(|_| found.end())
        };
        self.at += by.unwrap_or(0) as u64;
        by.is_some()
    }
}
