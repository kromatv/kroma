//! Scene/P2P release-name parsing: tokenize on separators, then classify each
//! token (resolution, codec, source, season/episode markers, flags); the title
//! is everything before the first structural marker.

mod markers;
mod tags;
mod tokens;
mod words;

use self::markers::{parse_codec, parse_resolution, parse_source};
use self::tokens::read_token;
use crate::ParsedRelease;

const SEPARATORS: [char; 10] = ['.', ' ', '_', '[', ']', '(', ')', '{', '}', ','];

pub(crate) fn tokenize(name: &str) -> impl Iterator<Item = &str> {
    name.split(SEPARATORS)
        .map(str::trim)
        .filter(|t| !t.is_empty())
}

pub fn parse_release_name(name: &str) -> ParsedRelease {
    let (body, group) = split_group(name);
    let tokens: Vec<String> = tokenize(body).map(str::to_string).collect();

    let mut out = ParsedRelease {
        group: group.map(str::to_string),
        ..ParsedRelease::default()
    };
    let mut first_marker: Option<usize> = None;
    for at in 0..tokens.len() {
        if read_token(&mut out, &tokens, at) {
            first_marker.get_or_insert(at);
        }
    }

    // A season with episodes is not a full-season pack even if COMPLETE-style
    // words appeared.
    if out.episode.is_some() {
        out.full_season = false;
    }

    let title_end = first_marker.unwrap_or(tokens.len());
    let title = strip_trailing_noise(&tokens[..title_end]);
    out.title = title.join(" ");
    tags::read_tags(&mut out, &tokens[title.len()..]);
    out
}

const TRAILING_NOISE: &[&str] = &[
    "complete",
    "completa",
    "integrale",
    "intégrale",
    "integral",
    "series",
    "serie",
    "multi",
    "multi3",
    "multi5",
    "dual",
    "dualaudio",
    "french",
    "truefrench",
    "vf",
    "vf2",
    "vff",
    "vfi",
    "vfq",
    "vq",
    "vo",
    "vost",
    "vostfr",
    "subfrench",
    "stfr",
    "english",
    "eng",
    "extended",
    "unrated",
    "uncut",
    "remastered",
    "imax",
];

fn strip_trailing_noise(run: &[String]) -> &[String] {
    let Some((_, rest)) = run.split_first() else {
        return run;
    };
    let noise = rest
        .iter()
        .rev()
        .take_while(|token| {
            TRAILING_NOISE
                .iter()
                .any(|word| token.eq_ignore_ascii_case(word))
        })
        .count();
    &run[..run.len() - noise]
}

// The group is the text after the LAST hyphen when it looks like a tag
// (alphanumeric, short, no spaces) and is not itself a known token
// ("WEB-DL", "HDR10-PLUS"...).
fn split_group(name: &str) -> (&str, Option<&str>) {
    let trimmed = name.trim();
    trimmed
        .rsplit_once('-')
        .map(|(body, tail)| (body, tail.trim()))
        .filter(|(_, tag)| is_group(tag))
        .map_or((trimmed, None), |(body, tag)| (body, Some(tag)))
}

fn is_group(tag: &str) -> bool {
    tag.len() <= 20
        && tag.chars().all(|c| c.is_ascii_alphanumeric())
        && tag.chars().any(|c| c.is_ascii_alphabetic())
        && !is_known_token(&tag.to_ascii_lowercase())
}

fn is_known_token(t: &str) -> bool {
    parse_codec(t).is_some()
        || parse_source(t, None).is_some()
        || parse_resolution(t).is_some()
        || matches!(t, "dl" | "rip" | "plus" | "e" | "hd")
}
