//! A subtitle cut in step with the film beside it, for a Google Cast TV. One
//! that is told of a whole subtitle beside a film still being written takes the
//! film for finished too, and stops where it was listed to. It also reads the
//! times of the cues from the start of the playlist, wherever in its title that
//! is.

use std::fmt::{self, Display, Formatter};

const LEFT_OUT: [&str; 2] = ["#EXT-X-MAP:", "#EXT-X-INDEPENDENT-SEGMENTS"];

/// A stretch of a title in milliseconds, its cues told from `origin` on. Written
/// as the name of the file that holds them.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Stretch {
    origin: u64,
    from: u64,
    to: u64,
}

impl Stretch {
    /// The stretch a file is named after.
    pub fn named(file: &str) -> Option<Self> {
        let mut ends = file.strip_suffix(".vtt")?.splitn(3, '-').map(str::parse);
        let mut next = || ends.next()?.ok();
        Some(Self {
            origin: next()?,
            from: next()?,
            to: next()?,
        })
    }

    /// The WebVTT file of the `cues` shown in this stretch, those that begin
    /// before it or end after it included.
    pub fn of(self, cues: &str) -> String {
        let shown = cues.split("\n\n").filter_map(|block| self.told(block));
        let file: Vec<_> = std::iter::once("WEBVTT".to_string()).chain(shown).collect();
        file.join("\n\n")
    }

    fn told(self, block: &str) -> Option<String> {
        let Some(cue) = Cue::read(block) else {
            return Some(block.to_string());
        };
        (cue.from < self.to && cue.to > self.from).then(|| cue.since(self.origin))
    }
}

impl Display for Stretch {
    fn fmt(&self, f: &mut Formatter<'_>) -> fmt::Result {
        write!(f, "{}-{}-{}.vtt", self.origin, self.from, self.to)
    }
}

struct Cue<'a> {
    name: &'a str,
    from: u64,
    to: u64,
    rest: &'a str,
}

impl<'a> Cue<'a> {
    fn read(block: &'a str) -> Option<Self> {
        let (head, tail) = block.split_once(" --> ")?;
        let (name, from) = head.split_at(head.rfind('\n').map_or(0, |line| line + 1));
        let (to, rest) = tail.split_at(tail.find(char::is_whitespace).unwrap_or(tail.len()));
        Some(Self {
            name,
            from: instant(from)?,
            to: instant(to)?,
            rest,
        })
    }

    fn since(&self, origin: u64) -> String {
        let from = clock(self.from.saturating_sub(origin));
        let to = clock(self.to.saturating_sub(origin));
        format!("{}{from} --> {to}{}", self.name, self.rest)
    }
}

fn instant(clock: &str) -> Option<u64> {
    let (clock, thousandths) = clock.split_once('.')?;
    let seconds = clock.split(':').try_fold(0, |sum: u64, part| {
        sum.checked_mul(60)?.checked_add(part.parse().ok()?)
    })?;
    seconds
        .checked_mul(1000)?
        .checked_add(thousandths.parse().ok()?)
}

fn clock(instant: u64) -> String {
    let (seconds, thousandths) = (instant / 1000, instant % 1000);
    let (minutes, seconds) = (seconds / 60, seconds % 60);
    let (hours, minutes) = (minutes / 60, minutes % 60);
    format!("{hours:02}:{minutes:02}:{seconds:02}.{thousandths:03}")
}

/// The playlist of a subtitle beside `film`, whose first segment starts `start`
/// seconds into the title: an entry as long as each of the film's, at the
/// address `cues` gives for its stretch, and the end once the film has one.
pub fn beside(film: &str, start: f64, cues: impl Fn(Stretch) -> String) -> String {
    let mut at = start;
    let mut playlist = String::with_capacity(film.len());
    for tag in film.lines().filter(|line| is_kept(line)) {
        playlist.push_str(tag);
        playlist.push('\n');
        if let Some(seconds) = length(tag) {
            playlist.push_str(&cues(Stretch {
                origin: milliseconds(start),
                from: milliseconds(at),
                to: milliseconds(at + seconds),
            }));
            playlist.push('\n');
            at += seconds;
        }
    }
    playlist
}

fn milliseconds(seconds: f64) -> u64 {
    (seconds * 1000.0).round() as u64
}

fn is_kept(line: &str) -> bool {
    line.starts_with('#') && !LEFT_OUT.iter().any(|tag| line.starts_with(tag))
}

fn length(tag: &str) -> Option<f64> {
    tag.strip_prefix("#EXTINF:")?
        .split(',')
        .next()?
        .parse()
        .ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    const CUES: &str = concat!(
        "00:01.000 --> 00:06.000\nBefore\n\n",
        "2\n00:00:05.500 --> 00:00:06.500 position:10%\nAcross the start\nin two lines\n\n",
        "00:00:11.999 --> 00:00:14.000\nAcross the end\n\n",
        "00:00:12.000 --> 00:00:14.000\nAfter\n\n",
        "01:01:07.000 --> 01:01:08.250\nAn hour later\n",
    );

    fn stretch(origin: u64, from: u64, to: u64) -> Stretch {
        Stretch { origin, from, to }
    }

    #[test]
    fn a_stretch_holds_every_cue_shown_in_it() {
        assert_eq!(
            stretch(0, 6000, 12_000).of(CUES),
            concat!(
                "WEBVTT\n\n",
                "2\n00:00:05.500 --> 00:00:06.500 position:10%\nAcross the start\nin two lines\n\n",
                "00:00:11.999 --> 00:00:14.000\nAcross the end",
            )
        );
    }

    #[test]
    fn cues_are_told_from_where_the_playlist_starts() {
        assert_eq!(
            stretch(6000, 6000, 11_000).of(CUES),
            "WEBVTT\n\n2\n00:00:00.000 --> 00:00:00.500 position:10%\nAcross the start\nin two lines"
        );
        assert_eq!(
            stretch(5000, 3_660_000, 3_670_000).of(CUES),
            "WEBVTT\n\n01:01:02.000 --> 01:01:03.250\nAn hour later\n"
        );
    }

    #[test]
    fn a_block_that_names_no_instant_is_kept_wherever_it_stands() {
        let styled = "STYLE\n::cue { color: red }\n\n00:x.000 --> 00:01.000\nOdd";

        assert_eq!(stretch(0, 0, 1).of(styled), format!("WEBVTT\n\n{styled}"));
    }

    #[test]
    fn a_cue_that_ends_the_subtitle_with_no_text_stands_in_its_own_stretch_alone() {
        let cues = "00:01.000 --> 00:02.000\nSaid\n\n18:55.217 --> 18:55.227";

        assert_eq!(
            stretch(0, 0, 6000).of(cues),
            "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nSaid"
        );
        assert_eq!(
            stretch(0, 1_134_000, 1_140_000).of(cues),
            "WEBVTT\n\n00:18:55.217 --> 00:18:55.227"
        );
    }

    #[test]
    fn a_stretch_is_read_back_from_the_name_of_its_file() {
        let named = stretch(300_305, 306_311, 312_317);

        assert_eq!(Stretch::named(&named.to_string()), Some(named));
        for file in ["cues.vtt", "0-6-12", "6-12.vtt", "0--6-12.vtt", "0-a-b.vtt"] {
            assert_eq!(Stretch::named(file), None, "{file}");
        }
    }

    #[test]
    fn a_subtitle_is_listed_as_far_as_the_film_and_ends_with_it() {
        let film = concat!(
            "#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-TARGETDURATION:6\n#EXT-X-PLAYLIST-TYPE:EVENT\n",
            "#EXT-X-INDEPENDENT-SEGMENTS\n#EXT-X-MAP:URI=\"init.mp4?t=token\"\n",
            "#EXTINF:6.006000,\nseg_00000.m4s?t=token\n",
            "#EXTINF:5.5,\nseg_00001.m4s?t=token\n#EXT-X-ENDLIST\n",
        );

        let playlist = beside(film, 30.0, |stretch| stretch.to_string());

        assert_eq!(
            playlist,
            concat!(
                "#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-TARGETDURATION:6\n#EXT-X-PLAYLIST-TYPE:EVENT\n",
                "#EXTINF:6.006000,\n30000-30000-36006.vtt\n",
                "#EXTINF:5.5,\n30000-36006-41506.vtt\n#EXT-X-ENDLIST\n",
            )
        );
    }
}
