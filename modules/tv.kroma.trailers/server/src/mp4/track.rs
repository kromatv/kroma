use super::boxes::Kind;

pub(crate) const MOVIE_TIMESCALE: u32 = 1000;

pub(crate) struct Edit {
    pub(crate) segment_duration: u64,
    pub(crate) media_time: i64,
    pub(crate) rate: u32,
}

pub(crate) struct Sample {
    pub(crate) offset: u64,
    pub(crate) size: u32,
    pub(crate) duration: u32,
    pub(crate) cto: i32,
    pub(crate) sync: bool,
}

pub(crate) struct Media {
    pub(crate) timescale: u32,
    pub(crate) language: u16,
    pub(crate) handler: Kind,
    pub(crate) hdlr: Vec<u8>,
    pub(crate) media_header: Vec<u8>,
    pub(crate) dinf: Vec<u8>,
    pub(crate) stsd: Vec<u8>,
}

pub(crate) struct Track {
    pub(crate) id: u32,
    pub(crate) width: u32,
    pub(crate) height: u32,
    pub(crate) movie_timescale: u32,
    pub(crate) edits: Vec<Edit>,
    pub(crate) media: Media,
    pub(crate) start: u64,
    pub(crate) samples: Vec<Sample>,
}

impl Track {
    pub(crate) fn duration(&self) -> u64 {
        self.samples.iter().map(|s| u64::from(s.duration)).sum()
    }

    pub(crate) fn movie_duration(&self) -> u64 {
        movie_time(self.duration(), self.media.timescale)
    }
}

pub(crate) fn movie_time(value: u64, timescale: u32) -> u64 {
    (u128::from(value) * u128::from(MOVIE_TIMESCALE) / u128::from(timescale)) as u64
}

pub(crate) fn longest(tracks: &[Track]) -> u64 {
    tracks.iter().map(Track::movie_duration).max().unwrap_or(0)
}
