use anyhow::{anyhow, bail, Result};

use super::reader::Reader;

pub(crate) type Kind = [u8; 4];

pub(crate) struct Head {
    pub(crate) kind: Kind,
    pub(crate) header: u8,
    pub(crate) size: u64,
}

impl Head {
    pub(crate) const MAX_BYTES: u64 = 16;

    pub(crate) fn read(bytes: &[u8], remaining: u64) -> Result<Self> {
        let mut reader = Reader::new(bytes);
        let small = reader.u32()?;
        let kind = reader.kind()?;
        let (header, size) = match small {
            0 => (8, remaining),
            1 => (16, reader.u64()?),
            n => (8, u64::from(n)),
        };
        Ok(Self { kind, header, size })
    }
}

pub(crate) struct Child<'a> {
    pub(crate) kind: Kind,
    pub(crate) body: &'a [u8],
    pub(crate) whole: &'a [u8],
}

impl<'a> Child<'a> {
    pub(crate) fn full(&self) -> Result<(u8, u32, Reader<'a>)> {
        let mut reader = Reader::new(self.body);
        let head = reader.u32()?;
        Ok(((head >> 24) as u8, head & 0x00ff_ffff, reader))
    }
}

pub(crate) fn children(buf: &[u8]) -> Result<Vec<Child<'_>>> {
    let mut out = Vec::new();
    let mut at = 0usize;
    while at < buf.len() {
        let head = Head::read(&buf[at..], (buf.len() - at) as u64)?;
        let header = usize::from(head.header);
        let size = usize::try_from(head.size).map_err(|_| anyhow!("a box too large"))?;
        if size < header || at + size > buf.len() {
            bail!("a {} box overruns its parent", printable(head.kind));
        }
        out.push(Child {
            kind: head.kind,
            body: &buf[at + header..at + size],
            whole: &buf[at..at + size],
        });
        at += size;
    }
    Ok(out)
}

pub(crate) fn every<'a>(buf: &'a [u8], kind: &Kind) -> Result<Vec<Child<'a>>> {
    let mut found = children(buf)?;
    found.retain(|child| &child.kind == kind);
    Ok(found)
}

pub(crate) fn find<'a>(buf: &'a [u8], kind: &Kind) -> Result<Option<Child<'a>>> {
    Ok(children(buf)?.into_iter().find(|child| &child.kind == kind))
}

pub(crate) fn need<'a>(buf: &'a [u8], kind: &Kind) -> Result<Child<'a>> {
    find(buf, kind)?.ok_or_else(|| anyhow!("no {} box", printable(*kind)))
}

pub(crate) fn printable(kind: Kind) -> String {
    kind.iter()
        .map(|b| {
            if b.is_ascii_graphic() {
                *b as char
            } else {
                '?'
            }
        })
        .collect()
}

#[cfg(test)]
mod tests;
