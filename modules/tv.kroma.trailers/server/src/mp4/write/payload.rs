use std::fs::File;
use std::io::{self, Read, Seek, SeekFrom, Write};

use anyhow::{bail, Result};

use crate::mp4::layout::Chunk;

const WIDE_FROM: u64 = u32::MAX as u64 - 64 * 1024 * 1024;

pub(super) struct Payload {
    pub(super) bytes: u64,
    chunks: Vec<Chunk>,
}

pub(super) struct Placed {
    pub(super) samples_per_chunk: Vec<u32>,
    pub(super) offsets: Vec<u64>,
    pub(super) wide: bool,
}

impl Payload {
    pub(super) fn of(chunks: Vec<Chunk>) -> Self {
        Self {
            bytes: chunks.iter().map(|c| c.bytes).sum(),
            chunks,
        }
    }

    fn wide(&self) -> bool {
        self.bytes > WIDE_FROM
    }

    pub(super) fn header(&self) -> Vec<u8> {
        if self.wide() {
            let size = (self.bytes + 16).to_be_bytes();
            return [&1u32.to_be_bytes()[..], b"mdat", &size].concat();
        }
        let size = ((self.bytes + 8) as u32).to_be_bytes();
        [&size[..], b"mdat"].concat()
    }

    pub(super) fn placed(&self, track: usize, start: u64) -> Placed {
        let mut placed = Placed {
            samples_per_chunk: Vec::new(),
            offsets: Vec::new(),
            wide: self.wide(),
        };
        let mut cursor = start;
        for chunk in &self.chunks {
            if chunk.track == track {
                placed.samples_per_chunk.push(chunk.count as u32);
                placed.offsets.push(cursor);
            }
            cursor += chunk.bytes;
        }
        placed
    }

    pub(super) fn copy(&self, inputs: &mut [File], out: &mut impl Write) -> Result<()> {
        for chunk in &self.chunks {
            let input = &mut inputs[chunk.track];
            input.seek(SeekFrom::Start(chunk.input))?;
            let copied = io::copy(&mut Read::take(input, chunk.bytes), out)?;
            if copied != chunk.bytes {
                bail!("an input ended inside a sample");
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests;
