use std::ops::RangeInclusive;

use super::words::{meaning_of, Words};
use crate::{AirDate, Codec, Res, Source};

const RESOLUTIONS: &Words<Res> = &[
    (Res::R2160, &["2160p", "4k", "uhd"]),
    (Res::R1080, &["1080p", "1080i"]),
    (Res::R720, &["720p"]),
    (Res::Sd, &["480p", "480i", "576p", "576i", "sd"]),
];

const FRAMES: &[(u32, u32, Res)] = &[
    (3840, 2000, Res::R2160),
    (1900, 1000, Res::R1080),
    (1200, 700, Res::R720),
    (640, 480, Res::Sd),
];

const CODECS: &Words<Codec> = &[
    (Codec::Hevc, &["x265", "h265", "h.265", "hevc"]),
    (Codec::H264, &["x264", "h264", "h.264", "avc"]),
    (Codec::Av1, &["av1"]),
    (Codec::Vp9, &["vp9"]),
    (Codec::Xvid, &["xvid", "divx"]),
];

const SOURCES: &Words<Source> = &[
    (Source::Remux, &["remux"]),
    (
        Source::BluRay,
        &["bluray", "blu-ray", "bdrip", "brrip", "bdremux"],
    ),
    (Source::WebDl, &["web-dl", "webdl"]),
    (Source::WebRip, &["webrip", "web-rip"]),
    (Source::Hdtv, &["hdtv", "pdtv", "dsr"]),
    (
        Source::Cam,
        &[
            "cam",
            "hdcam",
            "hd-cam",
            "hqcam",
            "hq-cam",
            "camrip",
            "cam-rip",
            "hdcamrip",
            "ts",
            "hdts",
            "hd-ts",
            "tsrip",
            "ts-rip",
            "hdtsrip",
            "hdts-rip",
            "telesync",
            "hdtelesync",
            "telecine",
            "screener",
            "dvdscr",
            "dvdscreener",
            "workprint",
        ],
    ),
    (
        Source::Dvd,
        &["dvd", "dvdrip", "dvd-rip", "dvdr", "dvd5", "dvd9"],
    ),
];

pub(super) fn parse_resolution(t: &str) -> Option<Res> {
    meaning_of(RESOLUTIONS, t).or_else(|| parse_frame(t))
}

fn parse_frame(t: &str) -> Option<Res> {
    let (width, height) = t.split_once('x')?;
    let width: u32 = width.parse().ok()?;
    let height: u32 = height.parse().ok()?;
    FRAMES
        .iter()
        .find(|(min_width, min_height, _)| width >= *min_width || height >= *min_height)
        .map(|(_, _, resolution)| *resolution)
}

pub(super) fn parse_codec(t: &str) -> Option<Codec> {
    meaning_of(CODECS, t)
}

pub(super) fn parse_source(t: &str, next: Option<&str>) -> Option<Source> {
    if t == "web" {
        return Some(split_web_source(next));
    }
    meaning_of(SOURCES, t)
}

fn split_web_source(next: Option<&str>) -> Source {
    match next {
        Some(word) if word.eq_ignore_ascii_case("rip") => Source::WebRip,
        _ => Source::WebDl,
    }
}

#[derive(Default)]
pub(super) struct EpisodeMarker {
    pub season: u32,
    pub season_end: Option<u32>,
    pub episode: Option<u32>,
    pub episode_end: Option<u32>,
}

pub(super) fn parse_episode_marker(t: &str, next: &[String]) -> Option<EpisodeMarker> {
    if let Some(rest) = t.strip_prefix('s') {
        return parse_s_marker(rest, next);
    }
    // NxMM: small left side only, so 1920x1080 stays a resolution.
    if let Some((s, e)) = t.split_once('x') {
        return parse_x_marker(s, e);
    }
    None
}

fn parse_s_marker(rest: &str, next: &[String]) -> Option<EpisodeMarker> {
    let tail = rest.trim_start_matches(|c: char| c.is_ascii_digit());
    let season = parse_digits(&rest[..rest.len() - tail.len()], 1..=2)?;
    if tail.is_empty() {
        return Some(episodes_apart(season, next).unwrap_or_else(|| whole_season(season, None)));
    }
    if let Some(end) = last_season(tail, season) {
        return Some(whole_season(season, Some(end)));
    }
    parse_episodes(season, &spelled_out(tail))
}

fn whole_season(season: u32, season_end: Option<u32>) -> EpisodeMarker {
    EpisodeMarker {
        season,
        season_end,
        ..EpisodeMarker::default()
    }
}

const EPISODE_WORDS: &[&str] = &["episodes", "episode", "eps", "ep"];

fn episodes_apart(season: u32, next: &[String]) -> Option<EpisodeMarker> {
    let word = next.first()?.to_ascii_lowercase();
    if !EPISODE_WORDS.contains(&word.as_str()) {
        return parse_episodes(season, &spelled_out(&word));
    }
    parse_episodes(season, &format!("e{}", next.get(1)?))
}

fn spelled_out(word: &str) -> String {
    EPISODE_WORDS
        .iter()
        .find_map(|spelling| word.strip_prefix(spelling))
        .filter(|number| number.starts_with(|c: char| c.is_ascii_digit()))
        .map_or_else(|| word.to_string(), |number| format!("e{number}"))
}

fn last_season(tail: &str, season: u32) -> Option<u32> {
    parse_digits(tail.strip_prefix("-s")?, 1..=2).filter(|&end| end > season)
}

fn parse_episodes(season: u32, tail: &str) -> Option<EpisodeMarker> {
    if !tail.starts_with('e') {
        return None;
    }
    let episodes = tail
        .split(['e', '-'])
        .filter(|part| !part.is_empty())
        .map(|part| parse_digits(part, 1..=3))
        .collect::<Option<Vec<u32>>>()?;
    let (first, last) = (*episodes.first()?, *episodes.last()?);
    Some(EpisodeMarker {
        season,
        season_end: None,
        episode: Some(first),
        episode_end: (last > first).then_some(last),
    })
}

const LAST_X_SEASON: u32 = 50;

fn parse_x_marker(season: &str, episode: &str) -> Option<EpisodeMarker> {
    Some(EpisodeMarker {
        season: parse_digits(season, 1..=2).filter(|&season| season <= LAST_X_SEASON)?,
        episode: Some(parse_digits(episode, 2..=3)?),
        ..EpisodeMarker::default()
    })
}

pub(super) fn parse_year(t: &str) -> Option<u32> {
    parse_digits(t, 4..=4).filter(|year| (1900..=2035).contains(year))
}

fn parse_digits(text: &str, lengths: RangeInclusive<usize>) -> Option<u32> {
    if !lengths.contains(&text.len()) || !text.chars().all(|c| c.is_ascii_digit()) {
        return None;
    }
    text.parse().ok()
}

pub(super) fn parse_air_date(from: &[String]) -> Option<AirDate> {
    let head = from.first()?;
    AirDate::parse(head).or_else(|| {
        let joined = format!("{head}-{}-{}", from.get(1)?, from.get(2)?);
        AirDate::parse(&joined)
    })
}
