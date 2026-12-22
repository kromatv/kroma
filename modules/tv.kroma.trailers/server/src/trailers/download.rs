use std::fs::{self, File};
use std::io;
use std::path::Path;

use anyhow::{anyhow, bail, Result};

use crate::innertube::Format;
use crate::web::Web;

const MAX_STREAM_BYTES: u64 = 1024 * 1024 * 1024;
const CHUNK_ATTEMPTS: usize = 3;

pub(super) struct Downloads<'a> {
    pub(super) web: &'a dyn Web,
    pub(super) user_agent: &'a str,
    pub(super) chunk_bytes: u64,
}

impl Downloads<'_> {
    pub(super) fn stream(&self, format: &Format, dest: &Path) -> Result<()> {
        let (url, size) = source(format)?;
        let separator = if url.contains('?') { '&' } else { '?' };
        let part = dest.with_file_name("part");
        let mut out = File::create(dest)?;
        let mut start = 0u64;
        while start < size {
            let next = (start + self.chunk_bytes).min(size);
            let range = format!("{url}{separator}range={start}-{}", next - 1);
            self.chunk(&range, &part, next - start)?;
            io::copy(&mut File::open(&part)?, &mut out)?;
            start = next;
        }
        let _ = fs::remove_file(&part);
        Ok(())
    }

    fn chunk(&self, url: &str, part: &Path, expected: u64) -> Result<()> {
        let mut last = anyhow!("no attempt was made");
        for _ in 0..CHUNK_ATTEMPTS {
            if let Err(error) = self.web.download(url, self.user_agent, part) {
                last = error;
                continue;
            }
            let got = fs::metadata(part)?.len();
            if got == expected {
                return Ok(());
            }
            last = anyhow!("a range of {expected} bytes came back as {got}");
        }
        Err(last)
    }
}

fn source(format: &Format) -> Result<(&str, u64)> {
    let url = format
        .url
        .as_deref()
        .ok_or_else(|| anyhow!("the format has no address"))?;
    let size = format
        .size()
        .ok_or_else(|| anyhow!("the format has no length"))?;
    if size > MAX_STREAM_BYTES {
        bail!("a stream of {size} bytes is larger than a trailer");
    }
    Ok((url, size))
}

#[cfg(test)]
mod tests;
