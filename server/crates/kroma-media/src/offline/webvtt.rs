//! WebVTT as the lines a film kept on a device shows.

use std::ops::Range;

use kv1::{Line, Style};

use crate::subtitles::instant;

/// The lines of `webvtt` that say something, with the letters that are not
/// written plainly.
pub(super) fn lines(webvtt: &str) -> Vec<Line> {
    let mut lines = Vec::new();
    let mut rest = webvtt.lines();
    while let Some(line) = rest.next() {
        let Some((from, to)) = times(line) else { continue };
        let said: Vec<&str> = rest.by_ref().take_while(|line| !line.trim().is_empty()).collect();
        let Plain { text, styles, .. } = Plain::of(&said.join("\n"));
        if !text.trim().is_empty() {
            lines.push(Line { from, to, text, styles });
        }
    }
    lines
}

fn times(line: &str) -> Option<(u64, u64)> {
    let (from, to) = line.split_once("-->")?;
    let times = (instant(from.trim())?, instant(to.split_whitespace().next()?)?);
    (times.0 < times.1).then_some(times)
}

#[derive(Default)]
struct Plain {
    text: String,
    letters: u16,
    styles: Vec<(Range<u16>, Style)>,
    style: Style,
    since: u16,
}

impl Plain {
    fn of(said: &str) -> Self {
        let mut plain = Self::default();
        let mut rest = said;
        while let Some(at) = rest.find(['<', '&']) {
            let (before, marked) = rest.split_at(at);
            plain.say(before);
            rest = plain.mark(marked);
        }
        plain.say(rest);
        plain.turn(Style::default());
        plain
    }

    fn say(&mut self, text: &str) {
        let letters = u16::try_from(text.chars().count()).unwrap_or(u16::MAX);
        self.letters = self.letters.saturating_add(letters);
        self.text.push_str(text);
    }

    // Takes the tag or the named letter `marked` begins with, and answers what
    // follows it. One that never ends is text like any other.
    fn mark<'a>(&mut self, marked: &'a str) -> &'a str {
        let is_tag = marked.starts_with('<');
        let ends = marked.find(if is_tag { '>' } else { ';' });
        let named = ends.and_then(|end| Some((marked.get(1..end)?, marked.get(end + 1..)?)));
        match named {
            Some((tag, rest)) if is_tag => {
                self.tag(tag);
                rest
            }
            Some((name, rest)) if letter(name).is_some() => {
                self.say(letter(name).unwrap_or_default());
                rest
            }
            _ => {
                let (first, rest) = marked.split_at(1);
                self.say(first);
                rest
            }
        }
    }

    fn tag(&mut self, tag: &str) {
        let closes = tag.starts_with('/');
        let name = tag.trim_start_matches('/').split(['.', ' ', '\t', '\n']).next();
        let mut style = self.style;
        match name {
            Some("b") => style.bold = !closes,
            Some("i") => style.italic = !closes,
            Some("u") => style.underlined = !closes,
            _ => return,
        }
        self.turn(style);
    }

    fn turn(&mut self, style: Style) {
        if style == self.style {
            return;
        }
        if self.style != Style::default() && self.since < self.letters {
            self.styles.push((self.since..self.letters, self.style));
        }
        (self.style, self.since) = (style, self.letters);
    }
}

fn letter(name: &str) -> Option<&'static str> {
    const LETTERS: [(&str, &str); 7] = [
        ("amp", "&"),
        ("lt", "<"),
        ("gt", ">"),
        ("quot", "\""),
        ("nbsp", "\u{a0}"),
        ("lrm", "\u{200e}"),
        ("rlm", "\u{200f}"),
    ];
    LETTERS.iter().find(|(known, _)| *known == name).map(|(_, letter)| *letter)
}

#[cfg(test)]
mod tests;
