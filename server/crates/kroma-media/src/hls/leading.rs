use super::boxes::top;
use super::covered::Answer;
use super::excerpt::excerpt;
use super::fragment::{only, tracks};
use super::samples::{Sample, samples_of};

const NON_SYNC: u32 = 0x01_0000;

pub(super) fn opened(segment: Vec<u8>, idx: Option<u64>, answer: Option<&Answer>) -> Vec<u8> {
    let opening = answer.map_or(0, |answer| answer.first);
    if idx == Some(opening) {
        without_leading_pictures(segment)
    } else {
        segment
    }
}

fn without_leading_pictures(segment: Vec<u8>) -> Vec<u8> {
    let Some((pictures, leading)) = leading_of(&segment) else {
        return segment;
    };
    excerpt(&segment, |moment| {
        moment.track != pictures || !leading.contains(&moment.index)
    })
    .unwrap_or(segment)
}

// The track that has them, and which of its samples they are.
fn leading_of(segment: &[u8]) -> Option<(u32, Vec<usize>)> {
    let moof = only(segment, 0..segment.len(), b"moof")?;
    let media = top(segment, b"mdat")?;
    let tracks = tracks(segment, &moof)?;
    if tracks.iter().any(|track| track.data < media.body) {
        return None;
    }
    tracks.iter().find_map(|track| {
        let leading = leading(&samples_of(segment, track)?, track.trun.version(segment));
        (!leading.is_empty()).then_some((track.id(segment)?, leading))
    })
}

fn leading(samples: &[Sample], version: u8) -> Vec<usize> {
    let Some(key) = samples.first().filter(|key| key.flags & NON_SYNC == 0) else {
        return Vec::new();
    };
    let shown = key.presented(0, version);
    let mut decoded = 0;
    let mut leading = Vec::new();
    for (index, pair) in samples.windows(2).enumerate() {
        decoded += i64::from(pair[0].duration);
        if pair[1].flags & NON_SYNC == 0 {
            break;
        }
        if pair[1].presented(decoded, version) < shown {
            leading.push(index + 1);
        }
    }
    leading
}

#[cfg(test)]
pub(super) mod testing;

#[cfg(test)]
mod tests;
