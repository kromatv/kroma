//! The `{...}` token vocabulary: resolve one token against a [`NameContext`],
//! honoring the optional `:spec` suffix (zero-pad width for numbers, byte
//! truncation for strings, `EN+DE` language filter for MediaInfo tokens).

use super::NameContext;
use super::title::{clean_title, first_character, title_the};
use super::truncate::truncate;

// Characters that may decorate a token inside the braces (`{[Quality Full]}`,
// `{-Release Group}`); the decoration is emitted only when the token resolves
// to a non-empty value, matching Radarr's presets.
const DECO: &[char] = &['[', ']', '(', ')', '-', '_', '.', ' '];

/// Render one `{...}` token (the text between the braces) against `ctx`, peeling
/// any leading/trailing decoration and re-attaching it only when the token has
/// a value.
pub fn resolve_token(inner: &str, ctx: &NameContext) -> String {
    let prefix: String = inner.chars().take_while(|c| DECO.contains(c)).collect();
    let suffix: String = inner
        .chars()
        .rev()
        .take_while(|c| DECO.contains(c))
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .collect();
    // Decoration alone leaves the two halves overlapping, and there is no token
    // between them to resolve.
    let Some(core) = inner.get(prefix.len()..inner.len().saturating_sub(suffix.len())) else {
        return String::new();
    };
    let value = resolve_core(core, ctx);
    if value.is_empty() {
        String::new()
    } else {
        format!("{prefix}{value}{suffix}")
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum SoleEnglish {
    Hidden,
    Shown,
}

enum Token {
    Padded(fn(&NameContext) -> Option<u32>),
    Number(fn(&NameContext) -> Option<u64>),
    Languages(fn(&NameContext) -> &[String], SoleEnglish),
    Text(fn(&NameContext) -> String),
    Field(fn(&NameContext) -> &Option<String>),
}

const TOKENS: &[(&[&str], Token)] = &[
    (&["season", "seasonnumber"], Token::Padded(|c| c.season)),
    (&["episode", "episodenumber"], Token::Padded(|c| c.episode)),
    (
        &["year", "releaseyear"],
        Token::Number(|c| c.year.map(u64::from)),
    ),
    (&["tmdbid"], Token::Number(|c| c.tmdb_id)),
    (
        &["mediainfoaudiolanguages"],
        Token::Languages(|c| &c.audio_languages, SoleEnglish::Hidden),
    ),
    (
        &["mediainfoaudiolanguagesall"],
        Token::Languages(|c| &c.audio_languages, SoleEnglish::Shown),
    ),
    (
        &["mediainfosubtitlelanguages"],
        Token::Languages(|c| &c.subtitle_languages, SoleEnglish::Shown),
    ),
    (
        &["title", "movietitle", "seriestitle", "titleyear"],
        Token::Text(|c| c.title.clone()),
    ),
    (
        &["cleantitle", "moviecleantitle", "seriescleantitle"],
        Token::Text(|c| clean_title(&c.title)),
    ),
    (
        &["titlethe", "movietitlethe", "seriestitlethe"],
        Token::Text(|c| title_the(&c.title)),
    ),
    (
        &["cleantitlethe", "moviecleantitlethe", "seriescleantitlethe"],
        Token::Text(|c| clean_title(&title_the(&c.title))),
    ),
    (
        &[
            "titlefirstcharacter",
            "movietitlefirstcharacter",
            "seriestitlefirstcharacter",
        ],
        Token::Text(|c| first_character(&c.title)),
    ),
    (
        &["quality", "qualityfull"],
        Token::Text(NameContext::quality_full),
    ),
    (&["qualitytitle"], Token::Text(NameContext::quality_title)),
    (
        &["mediainfovideobitdepth"],
        Token::Text(|c| c.video_bit_depth.map(|d| d.to_string()).unwrap_or_default()),
    ),
    (&["episodetitle"], Token::Field(|c| &c.episode_title)),
    (&["resolution"], Token::Field(|c| &c.resolution)),
    (
        &["codec", "videocodec", "mediainfovideocodec"],
        Token::Field(|c| &c.codec),
    ),
    (&["source"], Token::Field(|c| &c.source)),
    (&["releasegroup"], Token::Field(|c| &c.release_group)),
    (&["edition", "editiontags"], Token::Field(|c| &c.edition)),
    (&["imdbid"], Token::Field(|c| &c.imdb_id)),
    (&["mediainfoaudiocodec"], Token::Field(|c| &c.audio_codec)),
    (
        &["mediainfoaudiochannels"],
        Token::Field(|c| &c.audio_channels),
    ),
    (
        &[
            "mediainfovideodynamicrange",
            "mediainfovideodynamicrangetype",
        ],
        Token::Field(|c| &c.dynamic_range),
    ),
];

fn resolve_core(inner: &str, ctx: &NameContext) -> String {
    let (name, spec) = inner
        .split_once(':')
        .map_or((inner, None), |(n, s)| (n, Some(s)));
    let Some(token) = token_named(&token_key(name)) else {
        return String::new();
    };
    match token {
        Token::Padded(read) => read(ctx).map(|n| padded(n, spec)).unwrap_or_default(),
        Token::Number(read) => read(ctx).map(|n| n.to_string()).unwrap_or_default(),
        Token::Languages(read, sole_english) => langs(read(ctx), spec, *sole_english),
        Token::Text(read) => truncated(read(ctx), spec),
        Token::Field(read) => truncated(read(ctx).clone().unwrap_or_default(), spec),
    }
}

fn token_key(name: &str) -> String {
    name.chars()
        .filter(|c| c.is_alphanumeric())
        .collect::<String>()
        .to_lowercase()
}

fn token_named(key: &str) -> Option<&'static Token> {
    TOKENS
        .iter()
        .find(|(names, _)| names.contains(&key))
        .map(|(_, token)| token)
}

fn padded(n: u32, spec: Option<&str>) -> String {
    let width = spec
        .filter(|s| s.chars().all(|c| c == '0'))
        .unwrap_or_default()
        .len();
    format!("{n:0width$}")
}

fn truncated(value: String, spec: Option<&str>) -> String {
    match spec.and_then(|s| s.parse::<i32>().ok()) {
        Some(n) if n != 0 => truncate(&value, n),
        _ => value,
    }
}

// Render a `[EN+FR]` language tag with Radarr's include/exclude filter and the
// "hide a sole-English audio track" rule (footnote 2 in the token modal).
fn langs(all: &[String], spec: Option<&str>, sole_english: SoleEnglish) -> String {
    let shown = match spec.filter(|s| !s.is_empty()) {
        Some(spec) => filtered(all, spec),
        None if sole_english == SoleEnglish::Hidden && all == ["EN"] => Vec::new(),
        None => all.to_vec(),
    };
    if shown.is_empty() {
        String::new()
    } else {
        format!("[{}]", shown.join("+"))
    }
}

fn filtered(all: &[String], spec: &str) -> Vec<String> {
    let tokens = || spec.split('+').filter(|t| !t.is_empty());
    let include: Vec<String> = tokens()
        .filter(|t| excluded(t).is_none())
        .map(str::to_uppercase)
        .collect();
    let exclude: Vec<String> = tokens()
        .filter_map(excluded)
        .map(str::to_uppercase)
        .collect();
    all.iter()
        .filter(|l| include.is_empty() || include.contains(l))
        .filter(|l| !exclude.contains(l))
        .cloned()
        .collect()
}

fn excluded(token: &str) -> Option<&str> {
    token.strip_prefix('-').filter(|x| !x.is_empty())
}

#[cfg(test)]
mod tests {
    use super::super::render;
    use super::*;

    fn ctx() -> NameContext {
        NameContext {
            title: "The Matrix".into(),
            year: Some(1999),
            resolution: Some("2160p".into()),
            codec: Some("x265".into()),
            source: Some("Bluray".into()),
            release_group: Some("EVOLVE".into()),
            edition: Some("IMAX".into()),
            imdb_id: Some("tt0133093".into()),
            tmdb_id: Some(603),
            audio_codec: Some("EAC3".into()),
            audio_channels: Some("5.1".into()),
            video_bit_depth: Some(10),
            dynamic_range: Some("DV".into()),
            audio_languages: vec!["EN".into(), "FR".into()],
            subtitle_languages: vec!["FR".into()],
            ..Default::default()
        }
    }

    #[test]
    fn radarr_tokens_render() {
        let c = ctx();
        assert_eq!(render("{Movie CleanTitle}", &c), "The Matrix");
        assert_eq!(render("{Movie TitleThe}", &c), "Matrix, The");
        assert_eq!(render("{Movie CleanTitleThe}", &c), "Matrix The");
        assert_eq!(render("{Source}", &c), "Bluray");
        assert_eq!(render("{ImdbId}", &c), "tt0133093");
        assert_eq!(render("{TmdbId}", &c), "603");
        assert_eq!(render("[{MediaInfo VideoCodec}]", &c), "[x265]");
        assert_eq!(
            render("{MediaInfo AudioCodec} {MediaInfo AudioChannels}", &c),
            "EAC3 5.1"
        );
        assert_eq!(render("{MediaInfo VideoDynamicRange}", &c), "DV");
        assert_eq!(render("{MediaInfo VideoBitDepth}bit", &c), "10bit");
        assert_eq!(render("{MediaInfo AudioLanguages}", &c), "[EN+FR]");
        assert_eq!(render("{MediaInfo SubtitleLanguages}", &c), "[FR]");
        assert_eq!(render("[{Edition Tags}]", &c), "[IMAX]");
        // In-brace decoration is emitted only when the token has a value.
        assert_eq!(
            render("{Movie Title}{-Release Group}", &c),
            "The Matrix-EVOLVE"
        );
        assert_eq!(
            render("{Movie Title}{[Quality Full]}", &c),
            "The Matrix[Bluray-2160p]"
        );
        let no_group = NameContext {
            release_group: None,
            ..c
        };
        assert_eq!(
            render("{Movie Title}{-Release Group}", &no_group),
            "The Matrix"
        );
    }

    #[test]
    fn quality_full_with_proper() {
        let c = NameContext {
            source: Some("Bluray".into()),
            resolution: Some("1080p".into()),
            proper: true,
            ..Default::default()
        };
        assert_eq!(render("{Quality Full}", &c), "Bluray-1080p Proper");
        assert_eq!(render("{Quality Title}", &c), "Bluray-1080p");
    }

    #[test]
    fn language_filter_and_sole_english() {
        let both = ["EN".to_string(), "FR".to_string()];
        assert_eq!(langs(&both, Some("FR"), SoleEnglish::Hidden), "[FR]");
        assert_eq!(langs(&both, Some("-EN"), SoleEnglish::Hidden), "[FR]");
        // Sole English is hidden for AudioLanguages but kept for AudioLanguagesAll.
        assert_eq!(langs(&["EN".to_string()], None, SoleEnglish::Hidden), "");
        assert_eq!(langs(&["EN".to_string()], None, SoleEnglish::Shown), "[EN]");
    }

    #[test]
    fn number_token_without_pad_and_unknown_token() {
        let c = ctx();
        // No pad spec => plain number.
        assert_eq!(
            render(
                "S{season}",
                &NameContext {
                    season: Some(4),
                    ..Default::default()
                }
            ),
            "S4"
        );
        // Unknown token resolves to empty (and its decoration is dropped).
        assert_eq!(render("{Totally Unknown}", &c), "");
        assert_eq!(render("[{Totally Unknown}]", &c), "");
        // Year with no value renders empty.
        assert_eq!(render("{Release Year}", &NameContext::default()), "");
    }

    #[test]
    fn a_number_token_pads_only_to_a_spec_of_zeros() {
        let c = NameContext {
            season: Some(4),
            ..Default::default()
        };

        assert_eq!(render("{season:000}", &c), "004");
        assert_eq!(render("{season:13}", &c), "4");
        assert_eq!(render("{season:}", &c), "4");
    }

    #[test]
    fn a_sole_english_subtitle_track_keeps_its_tag() {
        let c = NameContext {
            subtitle_languages: vec!["EN".into()],
            ..Default::default()
        };

        assert_eq!(render("{MediaInfo SubtitleLanguages}", &c), "[EN]");
    }

    #[test]
    fn language_tokens_all_and_subtitle_spec() {
        // AudioLanguagesAll keeps a sole-English track (unlike AudioLanguages).
        let sole_en = NameContext {
            audio_languages: vec!["EN".into()],
            ..Default::default()
        };
        assert_eq!(render("{MediaInfo AudioLanguages}", &sole_en), "");
        assert_eq!(render("{MediaInfo AudioLanguagesAll}", &sole_en), "[EN]");
        // Subtitle languages honor an include+exclude spec.
        let subs = NameContext {
            subtitle_languages: vec!["EN".into(), "FR".into(), "DE".into()],
            ..Default::default()
        };
        assert_eq!(
            render("{MediaInfo SubtitleLanguages:EN+FR}", &subs),
            "[EN+FR]"
        );
        assert_eq!(
            render("{MediaInfo SubtitleLanguages:-EN}", &subs),
            "[FR+DE]"
        );
    }

    #[test]
    fn langs_include_and_exclude_together() {
        let all = ["EN".to_string(), "FR".to_string(), "DE".to_string()];
        // Include narrows, exclude then removes from the narrowed set.
        assert_eq!(langs(&all, Some("EN+FR+-FR"), SoleEnglish::Shown), "[EN]");
        // An empty filtered list yields no tag at all.
        assert_eq!(langs(&all, Some("JA"), SoleEnglish::Shown), "");
        // Empty spec is treated as no spec.
        assert_eq!(langs(&all, Some(""), SoleEnglish::Shown), "[EN+FR+DE]");
    }

    #[test]
    fn the_first_character_token_buckets_on_the_sort_title() {
        let c = NameContext {
            title: "The Matrix".into(),
            ..Default::default()
        };
        assert_eq!(
            render("{Movie Title First Character}/{Movie Title}", &c),
            "M/The Matrix"
        );

        let digits = NameContext {
            title: "2001: A Space Odyssey".into(),
            ..Default::default()
        };
        assert_eq!(render("{Title First Character}", &digits), "2");

        let punctuation = NameContext {
            title: "...And Justice for All".into(),
            ..Default::default()
        };
        assert_eq!(render("{Title First Character}", &punctuation), "A");

        let empty = NameContext {
            title: "!!!".into(),
            ..Default::default()
        };
        assert_eq!(render("{Title First Character}", &empty), "");
    }

    #[test]
    fn an_empty_language_filter_token_is_ignored() {
        let all = ["EN".to_string(), "FR".to_string(), "DE".to_string()];
        assert_eq!(langs(&all, Some("EN++FR"), SoleEnglish::Shown), "[EN+FR]");
        assert_eq!(langs(&all, Some("+"), SoleEnglish::Shown), "[EN+FR+DE]");
    }

    #[test]
    fn a_token_that_is_only_decoration_renders_empty_rather_than_panicking() {
        let c = ctx();

        assert_eq!(
            render("{Movie Title} { } {Release Year}", &c),
            "The Matrix 1999"
        );
        assert_eq!(render("{-}", &c), "");
        assert_eq!(render("{[]}", &c), "");
        assert_eq!(render("{...}", &c), "");
        assert_eq!(render("{}", &c), "");
    }

    #[test]
    fn string_token_truncation_spec() {
        let c = NameContext {
            title: "A Very Long Movie Title Here".into(),
            ..Default::default()
        };
        assert_eq!(render("{Movie Title:13}", &c), "A Very Lon...");
        // A zero spec is not a truncation (and not a pad): value unchanged.
        assert_eq!(
            render("{Movie Title:0}", &c),
            "A Very Long Movie Title Here"
        );
    }
}
