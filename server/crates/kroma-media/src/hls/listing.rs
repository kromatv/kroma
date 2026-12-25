//! The playlist a player reads, out of the one ffmpeg writes. ffmpeg cuts
//! [`PIECE_SECONDS`] pieces: the opening is listed piece by piece, so a player
//! far from the server shows a picture after two seconds of film rather than
//! six, and the rest [`GROUP_SECONDS`] at a time, so it asks no more often.

use super::cut::{Segment, segments_of};
use super::naming::{MOST_JOINED, joined_name, seg_index};
use super::part::Part;
use super::prelude::{pieces, rest_name};

pub(super) const PIECE_SECONDS: u32 = 2;
pub(super) const GROUP_SECONDS: u32 = 6;

const INDEPENDENT: &str = "#EXT-X-INDEPENDENT-SEGMENTS";
const TARGET: &str = "#EXT-X-TARGETDURATION:";
const END: &str = "#EXT-X-ENDLIST";

const PARTS_SECONDS: f64 = 4.0;
const PART_SECONDS: f64 = 0.5;
const REST_SECONDS: f64 = 2.0;
const SAME_INSTANT: f64 = 0.001;
const STOCK_SECONDS: f64 = 12.0;

/// How the opening of a film is listed.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) enum Detail {
    Pieces,
    /// Its first [`PARTS_SECONDS`] in parts, which do not each begin on a
    /// keyframe.
    Parts,
    /// [`Self::Parts`] as soon as the first of them are there.
    Begun,
    /// Its first [`STOCK_SECONDS`] in as few entries as any other film and with
    /// nothing past them, once they are all there.
    Stocked,
}

impl Detail {
    fn ends_in_the_opening(self, first: &Segment<'_>, last: &Segment<'_>) -> bool {
        match self {
            Self::Pieces | Self::Parts | Self::Begun => {
                first.starts_at() < f64::from(GROUP_SECONDS)
            }
            Self::Stocked => first.starts_at() < STOCK_SECONDS && last.ends_at >= STOCK_SECONDS,
        }
    }

    pub(super) fn is_in_parts(self) -> bool {
        matches!(self, Self::Parts | Self::Begun)
    }
}

/// How much film a file holds, and its name.
type Entry = (f64, String);

struct Group<'a> {
    pieces: Vec<&'a Segment<'a>>,
    detail: Detail,
}

impl Group<'_> {
    fn seconds(&self) -> f64 {
        self.pieces.iter().map(|piece| piece.seconds).sum()
    }

    fn whole(&self) -> bool {
        let ends = self.pieces.first().zip(self.pieces.last());
        ends.is_some_and(|(first, last)| self.detail.ends_in_the_opening(first, last))
            || self.seconds() >= f64::from(GROUP_SECONDS)
            || self.pieces.len() == MOST_JOINED
    }

    fn entries(&self) -> Vec<Entry> {
        let Some((first, last)) = self.pieces.first().zip(self.pieces.last()) else {
            return Vec::new();
        };
        let in_parts = self.detail.is_in_parts() && first.starts_at() < PARTS_SECONDS;
        match seg_index(first.name).filter(|_| in_parts) {
            Some(segment) => Part::all(segment, first.seconds, PART_SECONDS)
                .map(|part| (part.seconds(first.seconds), part.name()))
                .collect(),
            None => vec![(self.seconds(), joined_name(first.name, last.name))],
        }
    }
}

impl Segment<'_> {
    fn starts_at(&self) -> f64 {
        self.ends_at - self.seconds
    }
}

/// `written` as a player is told of it. A group still being written is left
/// out, so an entry never changes once it is listed.
pub(super) fn listed(written: &str, detail: Detail) -> String {
    let entries = entries(written, &segments_of(written), detail);
    let playlist = playlist(written, &entries);
    if detail.is_in_parts() {
        in_parts(&playlist)
    } else {
        playlist
    }
}

/// [`listed`] for a player told of the prelude first, whose playlist `prelude`
/// is: what `written` holds past it follows, cut into [`REST_SECONDS`] as far as
/// the opening goes.
pub(super) fn listed_after(prelude: &str, written: &str) -> String {
    let mut listed = pieces(prelude);
    let begun: f64 = listed.iter().map(|(seconds, _)| seconds).sum();
    let (opening, onward): (Vec<_>, Vec<_>) = segments_of(written)
        .into_iter()
        .filter(|segment| segment.ends_at > begun + SAME_INSTANT)
        .partition(|segment| segment.starts_at() < f64::from(GROUP_SECONDS));
    listed.extend(opening.iter().flat_map(|segment| rest(segment, begun)));
    listed.extend(entries(written, &onward, Detail::Pieces));
    in_parts(&playlist(written, &listed))
}

fn rest(segment: &Segment<'_>, begun: f64) -> impl Iterator<Item = Entry> {
    let seconds = segment.ends_at - segment.starts_at().max(begun);
    seg_index(segment.name)
        .into_iter()
        .flat_map(move |idx| Part::all(idx, seconds, REST_SECONDS))
        .map(move |part| (part.seconds(seconds), rest_name(part)))
}

fn entries(written: &str, segments: &[Segment<'_>], detail: Detail) -> Vec<Entry> {
    let ended = written.contains(END);
    groups_of(segments, detail)
        .iter()
        .filter(|group| ended || group.whole())
        .flat_map(Group::entries)
        .collect()
}

fn playlist(written: &str, entries: &[Entry]) -> String {
    let listed: String = entries
        .iter()
        .map(|(seconds, name)| format!("#EXTINF:{seconds:.6},\n{name}\n"))
        .collect();
    let end = if written.contains(END) {
        "#EXT-X-ENDLIST\n"
    } else {
        ""
    };
    format!("{}{listed}{end}", header(written, entries))
}

fn in_parts(playlist: &str) -> String {
    playlist.replacen(&format!("{INDEPENDENT}\n"), "", 1)
}

/// Whether the whole opening is there to be listed, or all there will ever be.
pub(super) fn has_its_opening(written: &str) -> bool {
    segments_of(written)
        .last()
        .is_some_and(|last| last.ends_at >= f64::from(GROUP_SECONDS))
        || written.contains(END)
}

/// Whether [`STOCK_SECONDS`] of film are listed past the first `skipped`, or all
/// there will ever be.
pub(super) fn has_its_stock(written: &str, skipped: f64) -> bool {
    let segments = segments_of(written);
    let listed: f64 = groups_of(&segments, Detail::Stocked)
        .iter()
        .filter(|group| group.whole())
        .map(Group::seconds)
        .sum();
    listed >= skipped + STOCK_SECONDS || written.contains(END)
}

fn groups_of<'a>(segments: &'a [Segment<'a>], detail: Detail) -> Vec<Group<'a>> {
    let mut groups: Vec<Group<'a>> = Vec::new();
    for segment in segments {
        match groups.last_mut().filter(|group| !group.whole()) {
            Some(growing) => growing.pieces.push(segment),
            None => groups.push(Group {
                pieces: vec![segment],
                detail,
            }),
        }
    }
    groups
}

fn header(written: &str, entries: &[Entry]) -> String {
    let longest = entries
        .iter()
        .map(|(seconds, _)| *seconds)
        .fold(f64::from(GROUP_SECONDS), f64::max);
    written
        .lines()
        .take_while(|line| !line.starts_with("#EXTINF:") && *line != END)
        .map(|line| match line.strip_prefix(TARGET) {
            Some(target) => format!("{TARGET}{}\n", lasting(target, longest)),
            None => format!("{line}\n"),
        })
        .collect()
}

fn lasting(target: &str, longest: f64) -> u64 {
    let longest = longest.ceil() as u64;
    let written = target.trim().parse().unwrap_or(longest);
    written.max(longest)
}

#[cfg(test)]
mod tests;
