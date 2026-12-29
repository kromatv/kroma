use std::ops::Range;

use crate::fragment::Lines;
use crate::track::NO_LANGUAGE;

const NOTHING: [u8; 2] = [0, 0];
const LONGEST: usize = u16::MAX as usize;

/// A line shown for a while, in milliseconds.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Line {
    /// When it comes up.
    pub from: u64,
    /// When it goes.
    pub to: u64,
    /// What it says.
    pub text: String,
    /// The letters of it, by their number, that are not written plainly.
    pub styles: Vec<(Range<u16>, Style)>,
}

/// How letters are written.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Style {
    /// In bold.
    pub bold: bool,
    /// In italics.
    pub italic: bool,
    /// With a line under them.
    pub underlined: bool,
}

/// The lines of one language, in the order they begin.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Text {
    /// By the three letters of ISO 639-2.
    pub language: Option<String>,
    /// What is said, and when.
    pub lines: Vec<Line>,
}

/// Text as a file holds it: lines of which no two are shown at once, each with
/// its bytes.
pub(super) struct Track {
    pub(super) language: [u8; 3],
    lines: Vec<(Range<u64>, Vec<u8>)>,
}

impl Track {
    /// `text` in a film of `lasting` milliseconds.
    pub(super) fn of(text: Text, lasting: u64) -> Self {
        let language = text.language.unwrap_or_default().into_bytes();
        let mut lines: Vec<(Range<u64>, Vec<u8>)> = Vec::with_capacity(text.lines.len());
        for (shown, together) in one_at_a_time(&text.lines, lasting) {
            lines.push((shown, written(&together)));
        }
        Self {
            language: language.as_slice().try_into().unwrap_or(NO_LANGUAGE),
            lines,
        }
    }

    /// The most its samples come to in a file of `parts` parts, with what is said
    /// of each: every line may have a silence before it, and every part end on one.
    pub(super) fn longest(&self, parts: usize) -> usize {
        const EACH: usize = 8;
        let lines: usize = self.lines.iter().map(|(_, bytes)| bytes.len() + EACH).sum();
        lines + (self.lines.len() + parts) * (NOTHING.len() + EACH)
    }

    /// When its samples begin in the part of the film between `edges`, or `None`
    /// where a line that began before lasts through all of it.
    pub(super) fn from(&self, (from, until): (u64, u64)) -> Option<u64> {
        let from = self.edge(from);
        (from < self.edge(until)).then_some(from)
    }

    /// What it has in the part of the film between `edges`. A line belongs to the
    /// part it begins in, whole.
    pub(super) fn run(&self, edges: (u64, u64)) -> (Lines, Vec<u8>) {
        let Some(from) = self.from(edges) else {
            return (Lines::default(), Vec::new());
        };
        let until = self.edge(edges.1);
        let mut run = (
            Lines {
                from,
                each: Vec::new(),
            },
            Vec::new(),
        );
        let mut at = from;
        let first = self.before(edges.0);
        let begun = self
            .lines
            .get(first..self.before(edges.1))
            .unwrap_or_default();
        for (shown, bytes) in begun {
            show(&mut run, (shown.start - at, &NOTHING));
            show(&mut run, (shown.end - shown.start, bytes));
            at = shown.end;
        }
        show(&mut run, (until - at, &NOTHING));
        run
    }

    // How many lines begin before `time`.
    fn before(&self, time: u64) -> usize {
        self.lines.partition_point(|(shown, _)| shown.start < time)
    }

    // Where the samples of what comes before `time` end, which is later where a
    // line is still shown.
    fn edge(&self, time: u64) -> u64 {
        let last = self
            .before(time)
            .checked_sub(1)
            .and_then(|last| self.lines.get(last));
        last.map_or(time, |(shown, _)| shown.end.max(time))
    }
}

fn show((lines, all): &mut (Lines, Vec<u8>), (lasting, bytes): (u64, &[u8])) {
    if lasting > 0 {
        lines.each.push((lasting as u32, bytes.len() as u32));
        all.extend_from_slice(bytes);
    }
}

// Stretches of time with the lines shown in each, none where there are none.
fn one_at_a_time(lines: &[Line], lasting: u64) -> Vec<(Range<u64>, Vec<&Line>)> {
    let mut changes: Vec<u64> = lines.iter().flat_map(|line| [line.from, line.to]).collect();
    changes.push(lasting);
    changes.retain(|time| *time <= lasting);
    changes.sort_unstable();
    changes.dedup();
    let mut sorted: Vec<&Line> = lines.iter().collect();
    sorted.sort_by_key(|line| line.from);
    let mut stretches = Vec::new();
    let mut shown: Vec<&Line> = Vec::new();
    let mut waiting = sorted.into_iter().peekable();
    for (from, to) in changes.iter().zip(changes.iter().skip(1)) {
        shown.retain(|line| line.to > *from);
        while let Some(line) = waiting.next_if(|line| line.from <= *from) {
            shown.extend((line.to > *from).then_some(line));
        }
        if !shown.is_empty() {
            stretches.push((*from..*to, shown.clone()));
        }
    }
    stretches
}

// Lines under each other: how long the text is, the text, then the letters that
// are written in another way.
fn written(lines: &[&Line]) -> Vec<u8> {
    let mut text = String::new();
    let mut styles = Vec::new();
    for line in lines {
        if text.len() + line.text.len() >= LONGEST {
            break;
        }
        if !text.is_empty() {
            text.push('\n');
        }
        let before = text.chars().count() as u16;
        let moved = |(letters, style): &(Range<u16>, Style)| {
            (letters.start + before, letters.end + before, *style)
        };
        styles.extend(line.styles.iter().map(moved));
        text.push_str(&line.text);
    }
    let mut written = (text.len() as u16).to_be_bytes().to_vec();
    written.extend_from_slice(text.as_bytes());
    if !styles.is_empty() {
        written.extend(styled(&styles));
    }
    written
}

fn styled(styles: &[(u16, u16, Style)]) -> Vec<u8> {
    const FONT: u16 = 1;
    const SIZE: u8 = 16;
    const WHITE: [u8; 4] = [0xFF; 4];
    let mut boxes = crate::fragment::Writer::default();
    boxes.within(b"styl", |boxes| {
        boxes.u16(styles.len() as u16);
        for (from, to, style) in styles {
            [*from, *to, FONT]
                .iter()
                .for_each(|value| boxes.u16(*value));
            let faces = [(style.bold, 1), (style.italic, 2), (style.underlined, 4)];
            boxes.u8(faces
                .iter()
                .map(|(is_on, face)| u8::from(*is_on) * face)
                .sum());
            boxes.u8(SIZE);
            boxes.bytes(&WHITE);
        }
    });
    boxes.into_bytes()
}

#[cfg(test)]
mod tests;
