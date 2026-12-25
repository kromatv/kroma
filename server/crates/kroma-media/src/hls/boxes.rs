use std::ops::Range;

#[derive(Clone, Copy)]
pub(super) struct Child {
    pub(super) kind: [u8; 4],
    pub(super) start: usize,
    pub(super) body: usize,
    end: usize,
}

impl Child {
    pub(super) fn inner(&self) -> Range<usize> {
        self.body..self.end
    }

    pub(super) fn version(&self, buf: &[u8]) -> u8 {
        buf.get(self.body).copied().unwrap_or(0)
    }
}

pub(super) struct Children<'a> {
    buf: &'a [u8],
    at: usize,
    end: usize,
}

pub(super) fn children(buf: &[u8], within: Range<usize>) -> Children<'_> {
    Children {
        buf,
        at: within.start,
        end: within.end.min(buf.len()),
    }
}

pub(super) fn top(buf: &[u8], kind: &[u8; 4]) -> Option<Child> {
    children(buf, 0..buf.len()).find(|child| &child.kind == kind)
}

pub(super) fn first(buf: &[u8], parent: &Child, kind: &[u8; 4]) -> Option<Child> {
    children(buf, parent.inner()).find(|child| &child.kind == kind)
}

pub(super) fn sample_entries<'a>(buf: &'a [u8], trak: &Child) -> Option<Children<'a>> {
    let stsd = [b"mdia", b"minf", b"stbl", b"stsd"]
        .into_iter()
        .try_fold(*trak, |parent, kind| first(buf, &parent, kind))?;
    Some(children(buf, stsd.body + 8..stsd.inner().end))
}

impl Iterator for Children<'_> {
    type Item = Child;

    fn next(&mut self) -> Option<Child> {
        let child = child_at(self.buf, self.at, self.end)?;
        self.at = child.end;
        Some(child)
    }
}

fn child_at(buf: &[u8], start: usize, limit: usize) -> Option<Child> {
    let kind = read(buf, start.checked_add(4)?)?;
    let (body, size) = extent(buf, start, limit)?;
    let end = start.checked_add(size)?;
    (body <= end && end <= limit).then_some(Child {
        kind,
        start,
        body,
        end,
    })
}

fn extent(buf: &[u8], start: usize, limit: usize) -> Option<(usize, usize)> {
    let (header, size) = match read_u32(buf, start)? {
        0 => return Some((start + 8, limit.checked_sub(start)?)),
        1 => (16, read_u64(buf, start + 8)?),
        declared => (8, u64::from(declared)),
    };
    Some((start + header, usize::try_from(size).ok()?))
}

fn read<const N: usize>(buf: &[u8], at: usize) -> Option<[u8; N]> {
    buf.get(at..)?.first_chunk().copied()
}

pub(super) fn read_u32(buf: &[u8], at: usize) -> Option<u32> {
    read(buf, at).map(u32::from_be_bytes)
}

pub(super) fn read_u64(buf: &[u8], at: usize) -> Option<u64> {
    read(buf, at).map(u64::from_be_bytes)
}

pub(super) fn write_u32(buf: &mut [u8], at: usize, value: u32) {
    if let Some(field) = at.checked_add(4).and_then(|end| buf.get_mut(at..end)) {
        field.copy_from_slice(&value.to_be_bytes());
    }
}

pub(super) fn read_time(buf: &[u8], at: usize, version: u8) -> Option<u64> {
    match version {
        1 => read_u64(buf, at),
        _ => read_u32(buf, at).map(u64::from),
    }
}

pub(super) fn write_time(buf: &mut [u8], at: usize, version: u8, value: u64) {
    let wide = value.to_be_bytes();
    let narrow = u32::try_from(value).unwrap_or(u32::MAX).to_be_bytes();
    let bytes: &[u8] = if version == 1 { &wide } else { &narrow };
    if let Some(field) = at
        .checked_add(bytes.len())
        .and_then(|end| buf.get_mut(at..end))
    {
        field.copy_from_slice(bytes);
    }
}

pub(super) fn reduce<N: TryInto<u64>>(buf: &mut [u8], field: (usize, u8), by: N) {
    let by = by.try_into().unwrap_or(u64::MAX);
    adjust(buf, field, |value| value.saturating_sub(by));
}

pub(super) fn raise(buf: &mut [u8], field: (usize, u8), by: u64) {
    adjust(buf, field, |value| value.saturating_add(by));
}

fn adjust(buf: &mut [u8], (at, version): (usize, u8), change: impl FnOnce(u64) -> u64) {
    if let Some(value) = read_time(buf, at, version) {
        write_time(buf, at, version, change(value));
    }
}

#[cfg(test)]
mod tests;
