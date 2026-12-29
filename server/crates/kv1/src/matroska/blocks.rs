use super::ebml::{Element, child, coded, element};
use crate::bytes::{believed, number, read};

pub(super) const CLUSTER: u64 = 0x1F43_B675;
pub(super) const TIMESTAMP: u64 = 0xE7;
pub(super) const SIMPLE_BLOCK: u64 = 0xA3;
pub(super) const BLOCK_GROUP: u64 = 0xA0;
const BLOCK: u64 = 0xA1;
pub(super) const LEANS_ON: u64 = 0xFB;
const KEY: u8 = 0x80;

/// A block of a cluster. One the read ended in the middle of is told of all the
/// same, with an end past what was read.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Block {
    pub(super) track: u64,
    pub(super) time: i64,
    pub(super) is_key: bool,
    pub(super) at: usize,
    pub(super) end: usize,
    pub(super) lacing: u8,
}

/// The blocks of a run of clusters, in the order of the file.
pub(super) struct Blocks<'a> {
    bytes: &'a [u8],
    at: usize,
    base: i64,
}

impl<'a> Blocks<'a> {
    /// `bytes` begin where a cluster does.
    pub(super) fn new(bytes: &'a [u8]) -> Self {
        Self {
            bytes,
            at: 0,
            base: 0,
        }
    }

    fn block(&self, found: Element, key: Option<bool>) -> Option<Block> {
        let (track, at) = coded(self.bytes, found.body, false)?;
        let [high, low, flags] = read(self.bytes, at)?;
        Some(Block {
            track,
            time: self.base + i64::from(i16::from_be_bytes([high, low])),
            is_key: key.unwrap_or(flags & KEY != 0),
            at: at + 3,
            end: found.end(),
            lacing: flags >> 1 & 3,
        })
    }

    fn held(&mut self, found: Element) -> Option<Block> {
        match found.id {
            SIMPLE_BLOCK => self.block(found, None),
            BLOCK_GROUP => self.grouped(found),
            TIMESTAMP => {
                let told = self.bytes.get(found.body..found.end())?;
                self.base = believed(number(told).cast_signed());
                None
            }
            _ => None,
        }
    }

    fn grouped(&self, group: Element) -> Option<Block> {
        let end = group.end().min(self.bytes.len());
        let block = element(self.bytes, group.body).filter(|first| first.id == BLOCK)?;
        let rest = self.bytes.get(block.end().min(end)..end)?;
        self.block(block, Some(child(rest, LEANS_ON).is_none()))
    }
}

impl Iterator for Blocks<'_> {
    type Item = Block;

    fn next(&mut self) -> Option<Block> {
        loop {
            let found = element(self.bytes, self.at)?;
            self.at = if found.id == CLUSTER {
                found.body
            } else {
                found.end()
            };
            if let Some(block) = self.held(found) {
                return Some(block);
            }
        }
    }
}

#[cfg(test)]
mod tests;
