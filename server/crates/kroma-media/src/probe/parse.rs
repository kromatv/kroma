//! Map ffprobe's output onto our best-effort [`ProbeResult`]: stream selection,
//! codec normalization, bit-depth and HDR-variant heuristics.

use kroma_module_wire::{AudioStream, ColorInfo, HdrFormat, SubtitleTrack, VideoStream};

use super::ffprobe_output::{FfChapter, FfStream, FfprobeOutput};
use super::pictures::attached_pictures;
use super::{Chapter, ProbeResult};

pub(super) fn build_result(raw: FfprobeOutput) -> ProbeResult {
    // Container order: the audio-relative index is exactly ffmpeg's `0:a:<n>`.
    let audio_tracks: Vec<AudioStream> = raw
        .streams
        .iter()
        .filter(|&s| s.codec_type.as_deref() == Some("audio"))
        .enumerate()
        .map(|(i, s)| build_audio(s, i as u32))
        .collect();
    let audio = audio_tracks.first().cloned();

    ProbeResult {
        duration_ms: raw.format.as_ref().and_then(|fmt| {
            fmt.duration
                .as_deref()
                .and_then(|d| d.parse::<f64>().ok())
                .map(|secs| (secs * 1000.0) as u64)
        }),
        // The cover-art test must stay inside the predicate, or a leading mjpeg
        // poster stream wins and nulls out the actual video.
        video: raw
            .streams
            .iter()
            .find(|&s| s.codec_type.as_deref() == Some("video") && !is_probably_cover_art(s))
            .map(build_video),
        audio,
        audio_tracks,
        subtitles: raw
            .streams
            .iter()
            .filter(|&s| s.codec_type.as_deref() == Some("subtitle"))
            .map(build_subtitle)
            .collect(),
        chapters: raw.chapters.iter().filter_map(build_chapter).collect(),
        pictures: attached_pictures(&raw.streams),
        unreadable: None,
    }
}

fn build_subtitle(s: &FfStream) -> SubtitleTrack {
    SubtitleTrack {
        language: s.language(),
        codec: normalize_codec(s.codec_name.as_deref()),
        title: s.title(),
        forced: s.disposition.as_ref().is_some_and(|d| d.forced == Some(1)),
    }
}

fn build_chapter(c: &FfChapter) -> Option<Chapter> {
    let start = c
        .start_time
        .as_deref()
        .and_then(|s| s.parse::<f64>().ok())?;
    let end = c.end_time.as_deref().and_then(|s| s.parse::<f64>().ok())?;
    if end <= start {
        return None;
    }
    Some(Chapter {
        start_ms: (start * 1000.0) as u64,
        end_ms: (end * 1000.0) as u64,
        title: c
            .tags
            .as_ref()
            .and_then(|t| t.title.clone())
            .filter(|t| !t.trim().is_empty()),
    })
}

fn is_probably_cover_art(stream: &FfStream) -> bool {
    matches!(stream.codec_name.as_deref(), Some("mjpeg") | Some("png"))
        && [stream.width, stream.height]
            .into_iter()
            .flatten()
            .all(|side| side <= 1000)
}

fn build_video(stream: &FfStream) -> VideoStream {
    let bit_depth = stream
        .bits_per_raw_sample
        .as_deref()
        .and_then(|s| s.parse::<u32>().ok())
        .or_else(|| pixel_format_bit_depth(stream.pix_fmt.as_deref()));

    let dovi = stream.dovi();
    let hdr_format = hdr_format(stream, bit_depth, dovi.is_some());
    let color = ColorInfo {
        primaries: stream.color_primaries.clone(),
        transfer: stream.color_transfer.clone(),
        matrix: stream.color_space.clone(),
    };

    VideoStream {
        codec: normalize_codec(stream.codec_name.as_deref()),
        width: stream.width,
        height: stream.height,
        hdr: hdr_format.is_some(),
        bit_depth,
        hdr_format,
        dolby_vision_profile: dovi.and_then(|d| d.dv_profile),
        color: (!color.is_empty()).then_some(color),
    }
}

fn build_audio(stream: &FfStream, index: u32) -> AudioStream {
    let (language, title) = (stream.language(), stream.title());
    AudioStream {
        index,
        codec: normalize_codec(stream.codec_name.as_deref()),
        channels: stream.channels,
        region: kroma_primitives::language::track_region(language.as_deref(), title.as_deref()),
        language,
        title,
        default: stream
            .disposition
            .as_ref()
            .is_some_and(|d| d.default == Some(1)),
    }
}

// The DOVI record outranks the transfer function, because a Dolby Vision stream
// can signal any transfer or none at all. HDR10+ is absent on purpose: its
// metadata is per-frame SEI that a header read cannot see, so a file carrying it
// is recorded as the HDR10 it also is.
fn hdr_format(stream: &FfStream, bit_depth: Option<u32>, dolby_vision: bool) -> Option<HdrFormat> {
    if dolby_vision {
        return Some(HdrFormat::DolbyVision);
    }
    match stream.color_transfer.as_deref().unwrap_or("") {
        "smpte2084" => return Some(HdrFormat::Hdr10),
        "arib-std-b67" => return Some(HdrFormat::Hlg),
        _ => {}
    }
    let wide_gamut = matches!(stream.color_primaries.as_deref().unwrap_or(""), "bt2020");
    let deep = bit_depth.is_some_and(|b| b >= 10);
    (deep && wide_gamut).then_some(HdrFormat::Hdr10)
}

const DEEP_PIXEL_FORMATS: [(u32, [&str; 3]); 2] =
    [(10, ["p10", "10le", "10be"]), (12, ["p12", "12le", "12be"])];

fn pixel_format_bit_depth(pix_fmt: Option<&str>) -> Option<u32> {
    let pix_fmt = pix_fmt.filter(|name| !name.is_empty())?;
    let deep = DEEP_PIXEL_FORMATS
        .iter()
        .find(|(_, marks)| marks.iter().any(|mark| pix_fmt.contains(mark)));
    Some(deep.map_or(8, |(depth, _)| *depth))
}

const CODEC_ALIASES: [(&str, &str); 13] = [
    ("h265", "hevc"),
    ("avc", "h264"),
    ("av01", "av1"),
    ("vp09", "vp9"),
    ("vp08", "vp8"),
    ("e-ac-3", "eac3"),
    ("ac-3", "ac3"),
    ("dca", "dts"),
    ("mp4a", "aac"),
    ("mp3float", "mp3"),
    ("srt", "subrip"),
    ("ssa", "ass"),
    ("hdmv_pgs_subtitle", "pgs"),
];

/// The lowercase canonical form clients expect.
pub fn normalize_codec(name: Option<&str>) -> String {
    let raw = name.unwrap_or("unknown").to_ascii_lowercase();
    CODEC_ALIASES
        .iter()
        .find(|(alias, _)| *alias == raw)
        .map_or(raw.as_str(), |(_, canonical)| canonical)
        .to_string()
}

#[cfg(test)]
mod tests;
