use std::path::Path;

use super::ours::{self, Done};

/// A work done by the library and by ffmpeg.
pub struct Work {
    /// What the table says it is.
    pub said: &'static str,
    /// The film it is done on.
    pub film: &'static str,
    pub ours: fn(&Path) -> Done,
    /// What ffmpeg is told to do, with the film at `FILM` and a folder at `OUT`.
    /// Nothing where it has no way to.
    pub ffmpeg: &'static str,
}

const FIRST: &str = "-i FILM -t 2 -map 0:v -map 0:a -c copy -f mp4 \
     -movflags frag_keyframe+delay_moov OUT/first.mp4";
const MIDDLE: &str = "-ss 60 -i FILM -t 2 -map 0:v -map 0:a -c copy -f mp4 \
     -movflags frag_keyframe+delay_moov OUT/middle.mp4";
const PIECES: &str = "-i FILM -map 0:v -map 0:a -c copy \
     -f hls -hls_time 2 -hls_segment_type fmp4 -hls_list_size 0 OUT/index.m3u8";
const FILE: &str = "-i FILM -map 0:v -map 0:a -c copy -movflags +faststart -f mp4 OUT/film.mp4";
const AAC: &str = "-i FILM -map 0:v -map 0:a -c:v copy -c:a aac -ac 2 -b:a 192k \
     -f hls -hls_time 2 -hls_segment_type fmp4 -hls_list_size 0 OUT/index.m3u8";
const LOUDNESS: &str = "-i FILM -filter_complex \
     asplit=2[all][two];[all]ebur128=peak=true:framelog=verbose[out];\
     [two]pan=mono|c0=FC,ebur128=framelog=verbose[middle] \
     -map [out] -f null - -map [middle] -f null -";
const LINES: &str = "-i FILM -map 0:s:0 -f webvtt OUT/one.vtt -map 0:s:1 -f webvtt OUT/two.vtt";
const LINE: &str = "-i FILM -map 0:s:0 -f webvtt OUT/one.vtt";
const NOTHING: &str = "";

const fn work(
    said: &'static str,
    (film, ours): (&'static str, fn(&Path) -> Done),
    ffmpeg: &'static str,
) -> Work {
    Work {
        said,
        film,
        ours,
        ffmpeg,
    }
}

const fn converted(said: &'static str, film: &'static str) -> Work {
    work(said, (film, ours::converted), AAC)
}

pub const WORKS: [Work; 16] = [
    work(
        "The first piece of a film",
        ("eac3.mkv", ours::first),
        FIRST,
    ),
    work(
        "A piece from the middle",
        ("eac3.mkv", ours::middle),
        MIDDLE,
    ),
    work("A whole film in pieces", ("eac3.mkv", ours::kept), PIECES),
    work("A whole film as one file", ("eac3.mp4", ours::file), FILE),
    converted("Its Dolby Digital Plus sound made AAC", "eac3.mkv"),
    converted("Its Dolby Digital sound made AAC", "ac3.mkv"),
    converted("Its DTS sound made AAC", "dts.mkv"),
    converted("Its TrueHD sound made AAC", "truehd.mkv"),
    converted("Its FLAC sound made AAC", "flac.mkv"),
    converted("Its Opus sound made AAC", "opus.mkv"),
    converted("Its AAC sound for six speakers made stereo", "aac.mkv"),
    work("How loud it is", ("eac3.mkv", ours::loudness), LOUDNESS),
    work(
        "All its lines of subtitles",
        ("subtitles.mkv", ours::lines),
        LINES,
    ),
    work(
        "One track of subtitles",
        ("subtitles.mkv", ours::line),
        LINE,
    ),
    work(
        "A minute of picture subtitles",
        ("subtitles.mkv", ours::minute),
        NOTHING,
    ),
    work(
        "All its picture subtitles",
        ("subtitles.mkv", ours::pictures),
        NOTHING,
    ),
];
