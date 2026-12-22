//! The stream-fact label vocabulary: turn a parsed release and a file's tracks
//! into the spellings a naming template renders (`1080p`, `x265`, `DTS-HD MA`).

use kroma_scene::{Codec, ParsedRelease, Res, Source};

const RESOLUTIONS: &[(Res, i64, &str)] = &[
    (Res::R2160, 3400, "2160p"),
    (Res::R1080, 1700, "1080p"),
    (Res::R720, 1200, "720p"),
    (Res::Sd, 640, "480p"),
];

fn resolution_label(is_one: impl Fn(Res, i64) -> bool) -> Option<String> {
    let (_, _, label) = RESOLUTIONS
        .iter()
        .find(|(res, from, _)| is_one(*res, *from))?;
    Some(label.to_string())
}

fn video_label(codec: Codec) -> &'static str {
    match codec {
        Codec::Hevc => "x265",
        Codec::H264 => "x264",
        Codec::Av1 => "AV1",
        Codec::Vp9 => "VP9",
        Codec::Xvid => "Xvid",
    }
}

fn source_label(source: Source) -> &'static str {
    match source {
        Source::Remux => "Remux",
        Source::BluRay => "Bluray",
        Source::WebDl => "WEBDL",
        Source::WebRip => "WEBRip",
        Source::Hdtv => "HDTV",
        Source::Dvd => "DVD",
        Source::Cam => "Cam",
    }
}

/// Resolution, codec and source in the spellings Sonarr/Radarr use (`1080p`,
/// `x265`, `Bluray`).
pub fn quality_from_parsed(
    parsed: &ParsedRelease,
) -> (Option<String>, Option<String>, Option<String>) {
    (
        parsed
            .resolution
            .and_then(|wanted| resolution_label(|res, _| res == wanted)),
        parsed.codec.map(video_label).map(str::to_string),
        parsed.source.map(source_label).map(str::to_string),
    )
}

pub fn resolution_from_width(width: Option<i64>) -> Option<String> {
    let width = width?;
    resolution_label(|_, from| width >= from)
}

pub fn codec_label(codec: Option<&str>) -> Option<String> {
    let codec = codec?.to_ascii_lowercase();
    Some(match codec.as_str() {
        "hevc" | "h265" | "x265" => "x265".to_string(),
        "h264" | "avc" | "x264" => "x264".to_string(),
        "av1" => "AV1".to_string(),
        _ => codec,
    })
}

/// Channel count to layout label, Radarr-style: `6` -> `5.1`.
pub fn audio_channels_label(channels: Option<u32>) -> Option<String> {
    match channels? {
        0 => None,
        with_a_subwoofer @ (3 | 6 | 7 | 8) => Some(format!("{}.1", with_a_subwoofer - 1)),
        n => Some(format!("{n}.0")),
    }
}

const NOT_THE_NAME_IN_CAPITALS: &[(&str, &str)] = &[
    ("ac-3", "AC3"),
    ("e-ac-3", "EAC3"),
    ("truehd", "TrueHD"),
    ("opus", "Opus"),
    ("vorbis", "Vorbis"),
];

/// Audio codec label in the spelling scene groups use: `eac3` -> `EAC3`.
pub fn audio_codec_label(codec: Option<&str>) -> Option<String> {
    let codec = codec.filter(|codec| !codec.is_empty())?;
    let spelled = NOT_THE_NAME_IN_CAPITALS
        .iter()
        .find(|(name, _)| name.eq_ignore_ascii_case(codec));
    Some(spelled.map_or_else(|| codec.to_uppercase(), |(_, label)| label.to_string()))
}

/// `HDR` / `DV` label, or `None` for SDR.
pub fn dynamic_range(hdr: bool, dolby_vision: bool) -> Option<String> {
    if dolby_vision {
        Some("DV".into())
    } else if hdr {
        Some("HDR".into())
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolution_from_width_buckets() {
        assert_eq!(resolution_from_width(None), None);
        assert_eq!(resolution_from_width(Some(0)), None);
        assert_eq!(resolution_from_width(Some(639)), None);
        assert_eq!(resolution_from_width(Some(-10)), None);
        assert_eq!(resolution_from_width(Some(640)).as_deref(), Some("480p"));
        assert_eq!(resolution_from_width(Some(1199)).as_deref(), Some("480p"));
        assert_eq!(resolution_from_width(Some(1200)).as_deref(), Some("720p"));
        assert_eq!(resolution_from_width(Some(1699)).as_deref(), Some("720p"));
        assert_eq!(resolution_from_width(Some(1700)).as_deref(), Some("1080p"));
        assert_eq!(resolution_from_width(Some(3399)).as_deref(), Some("1080p"));
        assert_eq!(resolution_from_width(Some(3400)).as_deref(), Some("2160p"));
        assert_eq!(resolution_from_width(Some(7680)).as_deref(), Some("2160p"));
    }

    #[test]
    fn codec_label_maps_known_and_passes_through() {
        assert_eq!(codec_label(Some("HEVC")).as_deref(), Some("x265"));
        assert_eq!(codec_label(Some("h265")).as_deref(), Some("x265"));
        assert_eq!(codec_label(Some("x265")).as_deref(), Some("x265"));
        assert_eq!(codec_label(Some("AVC")).as_deref(), Some("x264"));
        assert_eq!(codec_label(Some("h264")).as_deref(), Some("x264"));
        assert_eq!(codec_label(Some("x264")).as_deref(), Some("x264"));
        assert_eq!(codec_label(Some("AV1")).as_deref(), Some("AV1"));
        assert_eq!(codec_label(Some("VP9")).as_deref(), Some("vp9"));
        assert_eq!(codec_label(None), None);
    }

    #[test]
    fn audio_channels_label_layouts() {
        assert_eq!(audio_channels_label(None), None);
        assert_eq!(audio_channels_label(Some(0)), None);
        assert_eq!(audio_channels_label(Some(1)).as_deref(), Some("1.0"));
        assert_eq!(audio_channels_label(Some(2)).as_deref(), Some("2.0"));
        assert_eq!(audio_channels_label(Some(3)).as_deref(), Some("2.1"));
        assert_eq!(audio_channels_label(Some(6)).as_deref(), Some("5.1"));
        assert_eq!(audio_channels_label(Some(7)).as_deref(), Some("6.1"));
        assert_eq!(audio_channels_label(Some(8)).as_deref(), Some("7.1"));
        assert_eq!(audio_channels_label(Some(4)).as_deref(), Some("4.0"));
        assert_eq!(audio_channels_label(Some(5)).as_deref(), Some("5.0"));
    }

    #[test]
    fn audio_codec_label_maps_and_uppercases() {
        assert_eq!(audio_codec_label(Some("aac")).as_deref(), Some("AAC"));
        assert_eq!(audio_codec_label(Some("AC-3")).as_deref(), Some("AC3"));
        assert_eq!(audio_codec_label(Some("ac3")).as_deref(), Some("AC3"));
        assert_eq!(audio_codec_label(Some("e-ac-3")).as_deref(), Some("EAC3"));
        assert_eq!(audio_codec_label(Some("eac3")).as_deref(), Some("EAC3"));
        assert_eq!(audio_codec_label(Some("dts")).as_deref(), Some("DTS"));
        assert_eq!(audio_codec_label(Some("TrueHD")).as_deref(), Some("TrueHD"));
        assert_eq!(audio_codec_label(Some("flac")).as_deref(), Some("FLAC"));
        assert_eq!(audio_codec_label(Some("opus")).as_deref(), Some("Opus"));
        assert_eq!(audio_codec_label(Some("mp3")).as_deref(), Some("MP3"));
        assert_eq!(audio_codec_label(Some("vorbis")).as_deref(), Some("Vorbis"));
        assert_eq!(audio_codec_label(Some("wma")).as_deref(), Some("WMA"));
        assert_eq!(audio_codec_label(Some("")), None);
        assert_eq!(audio_codec_label(None), None);
    }

    #[test]
    fn dynamic_range_priority() {
        assert_eq!(dynamic_range(false, false), None);
        assert_eq!(dynamic_range(true, false).as_deref(), Some("HDR"));
        assert_eq!(dynamic_range(false, true).as_deref(), Some("DV"));
        assert_eq!(dynamic_range(true, true).as_deref(), Some("DV"));
    }

    #[test]
    fn a_parsed_release_names_its_resolution() {
        for (resolution, label) in [
            (Res::Sd, "480p"),
            (Res::R720, "720p"),
            (Res::R1080, "1080p"),
            (Res::R2160, "2160p"),
        ] {
            let parsed = ParsedRelease {
                resolution: Some(resolution),
                ..Default::default()
            };

            assert_eq!(
                quality_from_parsed(&parsed),
                (Some(label.into()), None, None)
            );
        }
    }

    #[test]
    fn a_parsed_release_names_its_codec() {
        for (codec, label) in [
            (Codec::Hevc, "x265"),
            (Codec::H264, "x264"),
            (Codec::Av1, "AV1"),
            (Codec::Vp9, "VP9"),
            (Codec::Xvid, "Xvid"),
        ] {
            let parsed = ParsedRelease {
                codec: Some(codec),
                ..Default::default()
            };

            assert_eq!(
                quality_from_parsed(&parsed),
                (None, Some(label.into()), None)
            );
        }
    }

    #[test]
    fn a_parsed_release_names_its_source() {
        for (source, label) in [
            (Source::Remux, "Remux"),
            (Source::BluRay, "Bluray"),
            (Source::WebDl, "WEBDL"),
            (Source::WebRip, "WEBRip"),
            (Source::Hdtv, "HDTV"),
            (Source::Dvd, "DVD"),
            (Source::Cam, "Cam"),
        ] {
            let parsed = ParsedRelease {
                source: Some(source),
                ..Default::default()
            };

            assert_eq!(
                quality_from_parsed(&parsed),
                (None, None, Some(label.into()))
            );
        }
    }

    #[test]
    fn a_release_that_says_nothing_names_nothing() {
        assert_eq!(
            quality_from_parsed(&ParsedRelease::default()),
            (None, None, None)
        );
    }
}
