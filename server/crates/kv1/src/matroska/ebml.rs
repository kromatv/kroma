use crate::bytes::number;

const WIDEST: usize = 8;

/// One element of a file: what it is, and where its content sits.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Element {
    pub(super) id: u64,
    pub(super) body: usize,
    /// How long its content is, or `None` where the file leaves it open.
    pub(super) len: Option<usize>,
}

impl Element {
    pub(super) fn end(&self) -> usize {
        self.len
            .map_or(usize::MAX, |len| self.body.saturating_add(len))
    }
}

/// A number whose first byte says how many follow, and where it ends. The mark
/// that says so is part of an id and not of a length.
pub(super) fn coded(bytes: &[u8], at: usize, is_marked: bool) -> Option<(u64, usize)> {
    let first = *bytes.get(at)?;
    let width = first.leading_zeros() as usize + 1;
    if width > WIDEST {
        return None;
    }
    let value = number(bytes.get(at..at + width)?);
    let mark = 1u64 << (7 * width);
    let value = if is_marked { value } else { value & (mark - 1) };
    Some((value, at + width))
}

pub(super) fn element(bytes: &[u8], at: usize) -> Option<Element> {
    let (id, len_at) = coded(bytes, at, true)?;
    let (len, body) = coded(bytes, len_at, false)?;
    let is_open = len == (1u64 << (7 * (body - len_at))) - 1;
    let len = usize::try_from(len).ok()?;
    Some(Element {
        id,
        body,
        len: (!is_open).then_some(len),
    })
}

/// The elements inside `bytes`, each with its content.
pub(super) fn children(bytes: &[u8]) -> impl Iterator<Item = (u64, &[u8])> {
    let mut at = 0;
    std::iter::from_fn(move || {
        let found = element(bytes, at)?;
        at = found.end().min(bytes.len());
        Some((found.id, bytes.get(found.body..at)?))
    })
}

pub(super) fn child(bytes: &[u8], id: u64) -> Option<&[u8]> {
    children(bytes)
        .find(|(found, _)| *found == id)
        .map(|(_, content)| content)
}

pub(super) fn float(bytes: &[u8]) -> f64 {
    match *bytes {
        [a, b, c, d] => f64::from(f32::from_be_bytes([a, b, c, d])),
        [a, b, c, d, e, f, g, h] => f64::from_be_bytes([a, b, c, d, e, f, g, h]),
        _ => 0.0,
    }
}
