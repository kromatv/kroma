use super::payload::Placed;
use crate::mp4::body::{boxed, full_box, Body};
use crate::mp4::track::{Sample, Track};

pub(super) fn stbl(track: &Track, placed: &Placed) -> Vec<u8> {
    let samples = &track.samples;
    let tables = [
        track.media.stsd.clone(),
        stts(samples),
        ctts(samples).unwrap_or_default(),
        stss(samples).unwrap_or_default(),
        stsc(&placed.samples_per_chunk),
        stsz(samples),
        chunk_offsets(placed),
    ];
    boxed(b"stbl", &[&tables.concat()])
}

fn runs<T: PartialEq + Copy>(values: impl Iterator<Item = T>) -> Vec<(u32, T)> {
    let mut out: Vec<(u32, T)> = Vec::new();
    for value in values {
        match out.last_mut() {
            Some((count, last)) if *last == value => *count += 1,
            _ => out.push((1, value)),
        }
    }
    out
}

fn run_lengths(values: impl Iterator<Item = u32>) -> Vec<u8> {
    let runs = runs(values);
    let mut body = Body::default();
    body.u32(runs.len() as u32);
    for (count, value) in runs {
        body.u32(count).u32(value);
    }
    body.0
}

fn stts(samples: &[Sample]) -> Vec<u8> {
    let durations = run_lengths(samples.iter().map(|s| s.duration));
    full_box(b"stts", (0, 0), &durations)
}

fn ctts(samples: &[Sample]) -> Option<Vec<u8>> {
    if samples.iter().all(|s| s.cto == 0) {
        return None;
    }
    let signed = samples.iter().any(|s| s.cto < 0);
    let offsets = run_lengths(samples.iter().map(|s| s.cto.cast_unsigned()));
    Some(full_box(b"ctts", (u8::from(signed), 0), &offsets))
}

fn stss(samples: &[Sample]) -> Option<Vec<u8>> {
    if samples.iter().all(|s| s.sync) {
        return None;
    }
    let keyframes: Vec<[u8; 4]> = (1u32..)
        .zip(samples)
        .filter(|(_, sample)| sample.sync)
        .map(|(number, _)| number.to_be_bytes())
        .collect();
    Some(full_box(b"stss", (0, 0), &counted(&keyframes)))
}

fn stsc(samples_per_chunk: &[u32]) -> Vec<u8> {
    let runs = runs(samples_per_chunk.iter().copied());
    let mut body = Body::default();
    body.u32(runs.len() as u32);
    let mut first_chunk = 1u32;
    for (chunks, samples) in runs {
        body.u32(first_chunk).u32(samples).u32(1);
        first_chunk += chunks;
    }
    full_box(b"stsc", (0, 0), &body.0)
}

fn stsz(samples: &[Sample]) -> Vec<u8> {
    let mut body = Body::default();
    if let [(count, size)] = runs(samples.iter().map(|s| s.size))[..] {
        body.u32(size).u32(count);
    } else {
        let sizes: Vec<[u8; 4]> = samples.iter().map(|s| s.size.to_be_bytes()).collect();
        body.u32(0).bytes(&counted(&sizes));
    }
    full_box(b"stsz", (0, 0), &body.0)
}

fn chunk_offsets(placed: &Placed) -> Vec<u8> {
    let offsets = placed.offsets.iter();
    if placed.wide {
        let wide: Vec<[u8; 8]> = offsets.map(|o| o.to_be_bytes()).collect();
        return full_box(b"co64", (0, 0), &counted(&wide));
    }
    let short: Vec<[u8; 4]> = offsets.map(|o| (*o as u32).to_be_bytes()).collect();
    full_box(b"stco", (0, 0), &counted(&short))
}

fn counted<const N: usize>(entries: &[[u8; N]]) -> Vec<u8> {
    let count = (entries.len() as u32).to_be_bytes();
    [&count, entries.as_flattened()].concat()
}

#[cfg(test)]
mod tests;
