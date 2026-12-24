use super::markers::{
    parse_air_date, parse_codec, parse_episode_marker, parse_resolution, parse_source, parse_year,
};
use crate::{ParsedRelease, Source};

struct Token<'a> {
    word: String,
    before: Option<&'a str>,
    after: &'a [String],
    from: &'a [String],
}

/// Reads the token at `at` into `out`, and says whether it marks the end of the title.
pub(super) fn read_token(out: &mut ParsedRelease, tokens: &[String], at: usize) -> bool {
    let token = Token {
        word: tokens[at].to_ascii_lowercase(),
        before: tokens[..at].last().map(String::as_str),
        after: &tokens[at + 1..],
        from: &tokens[at..],
    };
    read_flag(out, &token.word);
    read_dynamic_range(out, &token);
    read_encode(out, &token)
        || read_episodes(out, &token)
        || read_season_word(out, &token)
        || read_date(out, &token)
}

fn read_flag(out: &mut ParsedRelease, word: &str) {
    match word {
        "proper" => out.proper = true,
        "repack" | "rerip" => out.repack = true,
        "complete" | "integrale" | "intégrale" => out.full_season = true,
        _ => {}
    }
}

fn read_dynamic_range(out: &mut ParsedRelease, token: &Token) {
    match token.word.as_str() {
        "hdr" | "hdr10" => out.hdr = true,
        "hdr10+" | "hdr10plus" | "hdr10p" => {
            out.hdr = true;
            out.hdr10_plus = true;
        }
        "hlg" => out.hlg = true,
        "dv" | "dovi" => out.dolby_vision = true,
        "vision" => out.dolby_vision |= token.follows("dolby"),
        _ => {}
    }
}

fn read_encode(out: &mut ParsedRelease, token: &Token) -> bool {
    let next = token.after.first().map(String::as_str);
    if let Some(resolution) = parse_resolution(&token.word) {
        out.resolution = out.resolution.max(Some(resolution));
    } else if let Some(codec) = parse_codec(token.after_the_channels()) {
        out.codec = Some(codec);
    } else if let Some(source) = parse_source(&token.word, next) {
        out.source = Some(stronger_source(out.source, source));
    } else {
        return false;
    }
    true
}

fn stronger_source(held: Option<Source>, found: Source) -> Source {
    match found {
        Source::WebDl => held.unwrap_or(found),
        _ => found,
    }
}

fn read_episodes(out: &mut ParsedRelease, token: &Token) -> bool {
    let Some(marker) = parse_episode_marker(&token.word, token.after) else {
        return false;
    };
    out.season = out.season.or(Some(marker.season));
    out.season_end = out.season_end.or(marker.season_end);
    out.episode = out.episode.or(marker.episode);
    out.episode_end = out.episode_end.or(marker.episode_end);
    out.full_season |= marker.episode.is_none();
    true
}

const SEASON_WORDS: &[&str] = &["season", "seasons", "saison", "saisons"];

fn read_season_word(out: &mut ParsedRelease, token: &Token) -> bool {
    if !SEASON_WORDS.contains(&token.word.as_str()) {
        return false;
    }
    let Some((first, last)) = season_span(token.after) else {
        return false;
    };
    out.season = out.season.or(Some(first));
    out.season_end = out.season_end.or(last);
    out.full_season = out.episode.is_none();
    true
}

const RANGE_WORDS: &[&str] = &["a", "à", "to", "-"];

fn season_span(rest: &[String]) -> Option<(u32, Option<u32>)> {
    let head = rest.first()?;
    let (first, last) = match head.split_once('-') {
        Some((first, last)) => (season_number(first)?, season_number(last)),
        None => (season_number(head)?, spelled_range_end(rest)),
    };
    Some((first, last.filter(|&last| last > first)))
}

fn spelled_range_end(rest: &[String]) -> Option<u32> {
    let word = rest.get(1)?.to_lowercase();
    if !RANGE_WORDS.contains(&word.as_str()) {
        return None;
    }
    season_number(rest.get(2)?)
}

fn season_number(token: &str) -> Option<u32> {
    token.parse::<u32>().ok().filter(|&season| season <= 100)
}

// The last year-looking token wins ("2001 A Space Odyssey 1968" is from 1968),
// the first token never is one, and a year right before the last one belongs
// to the title ("Wonder Woman 1984 2020").
fn read_date(out: &mut ParsedRelease, token: &Token) -> bool {
    if token.before.is_none() {
        return false;
    }
    if let Some(date) = parse_air_date(token.from) {
        out.air_date = Some(date);
        out.year = Some(date.year);
        return true;
    }
    let year = parse_year(&token.word);
    out.year = year.or(out.year);
    year.is_some() && !token.is_followed_by_the_year()
}

impl Token<'_> {
    // "DD5.1x264" is cut into "DD5" and "1x264".
    fn after_the_channels(&self) -> &str {
        let front = self.before.unwrap_or_default().bytes().rev();
        let ends_on_one_digit = front.take_while(u8::is_ascii_digit).count() == 1;
        let codec = self.word.strip_prefix(|c: char| c.is_ascii_digit());
        codec.filter(|_| ends_on_one_digit).unwrap_or(&self.word)
    }

    fn follows(&self, word: &str) -> bool {
        self.before
            .is_some_and(|before| before.eq_ignore_ascii_case(word))
    }

    fn is_followed_by_the_year(&self) -> bool {
        let next = self.after.first();
        next.is_some_and(|word| parse_year(word).is_some()) && parse_air_date(self.after).is_none()
    }
}
