use super::track::Track;

const CHUNK_SECONDS: u64 = 1;
const CHUNK_BYTES: u64 = 2 * 1024 * 1024;

pub(crate) struct Chunk {
    pub(crate) track: usize,
    pub(crate) count: usize,
    pub(crate) input: u64,
    pub(crate) bytes: u64,
    start: u64,
}

pub(crate) fn plan(tracks: &[Track]) -> Vec<Chunk> {
    let mut chunks: Vec<Chunk> = tracks
        .iter()
        .enumerate()
        .flat_map(|(index, track)| chunk_track(index, track))
        .collect();
    chunks.sort_by(|a, b| {
        let at = |c: &Chunk| {
            u128::from(c.start) * 1_000_000 / u128::from(tracks[c.track].media.timescale)
        };
        at(a).cmp(&at(b)).then(a.track.cmp(&b.track))
    });
    chunks
}

fn chunk_track(index: usize, track: &Track) -> Vec<Chunk> {
    let limit = u64::from(track.media.timescale) * CHUNK_SECONDS;
    let mut out: Vec<Chunk> = Vec::new();
    let mut dts = 0u64;
    let mut span = 0u64;
    for sample in &track.samples {
        let joins = out.last().is_some_and(|last| {
            last.input + last.bytes == sample.offset && span < limit && last.bytes < CHUNK_BYTES
        });
        match out.last_mut() {
            Some(last) if joins => {
                last.count += 1;
                last.bytes += u64::from(sample.size);
            }
            _ => {
                span = 0;
                out.push(Chunk {
                    track: index,
                    count: 1,
                    input: sample.offset,
                    bytes: u64::from(sample.size),
                    start: dts,
                });
            }
        }
        span += u64::from(sample.duration);
        dts += u64::from(sample.duration);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    use crate::mp4::fixture::track;

    #[test]
    fn samples_contiguous_in_the_input_share_a_chunk() {
        let video = track(1000, &[(100, 10, 100), (110, 10, 100), (500, 10, 100)]);

        let chunks = counts(video);

        assert_eq!(chunks, [2, 1]);
    }

    fn counts(track: Track) -> Vec<usize> {
        plan(&[track]).iter().map(|chunk| chunk.count).collect()
    }

    #[test]
    fn a_chunk_takes_no_sample_once_it_holds_a_second() {
        let full = track(1000, &[(0, 1, 500), (1, 1, 500), (2, 1, 500)]);
        let nearly = track(1000, &[(0, 1, 999), (1, 1, 1), (2, 1, 500)]);
        let over = track(1000, &[(0, 1, 600), (1, 1, 600), (2, 1, 600)]);

        let chunks = [full, nearly, over].map(counts);

        assert_eq!(chunks, [[2, 1]; 3]);
    }

    #[test]
    fn a_chunk_takes_no_sample_once_it_holds_two_megabytes() {
        let megabyte = 1024 * 1024;
        let samples = [0, 1, 2].map(|n| (n * u64::from(megabyte), megabyte, 1));

        let chunks = counts(track(1000, &samples));

        assert_eq!(chunks, [2, 1]);
    }

    #[test]
    fn chunks_are_ordered_by_time_whatever_the_timescale_of_their_track() {
        let video = track(1000, &[(0, 1, 2000), (900, 1, 1000)]);
        let audio = track(48000, &[(0, 1, 48000), (900, 1, 48000)]);

        let chunks = plan(&[video, audio]);

        let order: Vec<(usize, u64)> = chunks.iter().map(|c| (c.track, c.input)).collect();
        assert_eq!(order, [(0, 0), (1, 0), (1, 900), (0, 900)]);
    }

    #[test]
    fn chunks_of_both_tracks_interleave_by_time() {
        let video = track(1000, &[(0, 1, 1000), (900, 1, 1000)]);
        let audio = track(48000, &[(0, 1, 48000), (900, 1, 48000)]);

        let chunks = plan(&[video, audio]);

        let order: Vec<(usize, u64)> = chunks.iter().map(|c| (c.track, c.input)).collect();
        assert_eq!(order, vec![(0, 0), (1, 0), (0, 900), (1, 900)]);
    }
}
