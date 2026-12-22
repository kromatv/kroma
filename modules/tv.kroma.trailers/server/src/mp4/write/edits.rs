use crate::mp4::body::{boxed, full_box, Body};
use crate::mp4::track::{movie_time, Edit, Track};

const NORMAL_RATE: u32 = 0x0001_0000;
const NO_MEDIA: i64 = -1;

pub(super) fn edts(track: &Track) -> Option<Vec<u8>> {
    let edits = edits_of(track);
    if edits.is_empty() {
        return None;
    }
    let version = u8::from(edits.iter().any(needs_long_times));
    let mut body = Body::default();
    body.u32(edits.len() as u32);
    for edit in edits {
        body.time(version, edit.segment_duration)
            .time(version, edit.media_time.cast_unsigned())
            .u32(edit.rate);
    }
    Some(boxed(b"edts", &[&full_box(b"elst", (version, 0), &body.0)]))
}

fn edits_of(track: &Track) -> Vec<Edit> {
    if !track.edits.is_empty() {
        return track.edits.iter().map(|edit| moved(edit, track)).collect();
    }
    if track.start == 0 {
        return Vec::new();
    }
    vec![
        Edit {
            segment_duration: movie_time(track.start, track.media.timescale),
            media_time: NO_MEDIA,
            rate: NORMAL_RATE,
        },
        Edit {
            segment_duration: track.movie_duration(),
            media_time: 0,
            rate: NORMAL_RATE,
        },
    ]
}

fn moved(edit: &Edit, track: &Track) -> Edit {
    let start = i64::try_from(track.start).unwrap_or(i64::MAX);
    let media_time = match edit.media_time {
        ..0 => NO_MEDIA,
        time => (time - start).max(0),
    };
    Edit {
        segment_duration: segment(edit, media_time, track),
        media_time,
        rate: edit.rate,
    }
}

fn segment(edit: &Edit, media_time: i64, track: &Track) -> u64 {
    if edit.segment_duration != 0 {
        return movie_time(edit.segment_duration, track.movie_timescale);
    }
    let skipped = u64::try_from(media_time).unwrap_or(0);
    movie_time(
        track.duration().saturating_sub(skipped),
        track.media.timescale,
    )
}

fn needs_long_times(edit: &Edit) -> bool {
    edit.segment_duration > u64::from(u32::MAX) || edit.media_time > i64::from(i32::MAX)
}

#[cfg(test)]
mod tests;
