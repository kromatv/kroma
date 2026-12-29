use std::ops::Range;

use super::ebml::coded;

const XIPH: u8 = 1;
const EVEN: u8 = 2;

/// Where each of the frames sits that share a block, whose content is `inside`.
pub(super) fn frames(bytes: &[u8], inside: Range<usize>, lacing: u8) -> Option<Vec<Range<usize>>> {
    if lacing == 0 {
        return Some(vec![inside]);
    }
    let count = usize::from(*bytes.get(inside.start)?) + 1;
    let sizes_at = inside.start + 1;
    let (sizes, first) = match lacing {
        XIPH => xiph(bytes, sizes_at, count - 1)?,
        EVEN => {
            let each = inside.end.checked_sub(sizes_at)? / count;
            (vec![each; count - 1], sizes_at)
        }
        _ => relative(bytes, sizes_at, count - 1)?,
    };
    laid_out(&sizes, first..inside.end)
}

fn laid_out(sizes: &[usize], inside: Range<usize>) -> Option<Vec<Range<usize>>> {
    let mut at = inside.start;
    let mut frames = Vec::with_capacity(sizes.len() + 1);
    for size in sizes {
        let end = at.checked_add(*size).filter(|end| *end <= inside.end)?;
        frames.push(at..end);
        at = end;
    }
    frames.push(at..inside.end);
    Some(frames)
}

fn xiph(bytes: &[u8], mut at: usize, count: usize) -> Option<(Vec<usize>, usize)> {
    let mut sizes = Vec::with_capacity(count);
    for _ in 0..count {
        let mut size = 0;
        loop {
            let more = *bytes.get(at)?;
            at += 1;
            size += usize::from(more);
            if more != u8::MAX {
                break;
            }
        }
        sizes.push(size);
    }
    Some((sizes, at))
}

// The first size as it is, each other as what it adds to the one before.
fn relative(bytes: &[u8], at: usize, count: usize) -> Option<(Vec<usize>, usize)> {
    let mut sizes = Vec::with_capacity(count);
    let mut at = at;
    let mut size = 0;
    for index in 0..count {
        let (told, next) = coded(bytes, at, false)?;
        let told = i64::try_from(told).ok()?;
        let middle = (1i64 << (7 * (next - at) - 1)) - 1;
        size += if index == 0 { told } else { told - middle };
        sizes.push(usize::try_from(size).ok()?);
        at = next;
    }
    Some((sizes, at))
}

#[cfg(test)]
mod tests;
