use super::naming::seg_index;

pub(super) struct Cut {
    pub(super) playlist: String,
    pub(super) first: String,
    pub(super) sequence: u64,
}

pub(super) struct Segment<'a> {
    extinf: &'a str,
    pub(super) name: &'a str,
    pub(super) seconds: f64,
    pub(super) ends_at: f64,
}

impl Segment<'_> {
    pub(super) fn starts_at(&self) -> f64 {
        self.ends_at - self.seconds
    }
}

/// `#EXT-X-MEDIA-SEQUENCE` names the first segment kept, which RFC 8216
/// §4.3.3.2 requires of a playlist that does not begin at sequence zero.
pub(super) fn from_the_second(playlist: &str, second: f64) -> Option<Cut> {
    let segments = segments_of(playlist);
    let at = segments
        .iter()
        .position(|segment| second < segment.ends_at)?;
    let first = segments[at].name;
    let sequence = seg_index(first)?;
    let header = header_before(playlist, first);
    let kept: String = segments[at..]
        .iter()
        .map(|segment| format!("{}\n{}\n", segment.extinf, segment.name))
        .collect();
    let end = if playlist.contains("\n#EXT-X-ENDLIST") {
        "#EXT-X-ENDLIST\n"
    } else {
        ""
    };
    Some(Cut {
        playlist: format!("{header}#EXT-X-MEDIA-SEQUENCE:{sequence}\n{kept}{end}"),
        first: first.to_string(),
        sequence,
    })
}

pub(super) fn segments_of(playlist: &str) -> Vec<Segment<'_>> {
    let mut segments = Vec::new();
    let mut extinf = "";
    let mut ends_at = 0.0;
    for line in playlist.lines().filter(|line| !line.is_empty()) {
        if line.starts_with("#EXTINF:") {
            extinf = line;
        } else if !line.starts_with('#') {
            let seconds = seconds_of(extinf);
            ends_at += seconds;
            segments.push(Segment {
                extinf,
                name: line.trim(),
                seconds,
                ends_at,
            });
        }
    }
    segments
}

fn seconds_of(extinf: &str) -> f64 {
    let seconds = extinf.trim_prefix("#EXTINF:");
    seconds.trim_end_matches(',').trim().parse().unwrap_or(0.0)
}

fn header_before(playlist: &str, segment: &str) -> String {
    const NOT_ITS_OWN: [&str; 3] = ["#EXTINF:", "#EXT-X-MEDIA-SEQUENCE", "#EXT-X-ENDLIST"];
    playlist
        .lines()
        .take_while(|line| line.trim() != segment)
        .filter(|line| line.starts_with('#'))
        .filter(|line| !NOT_ITS_OWN.iter().any(|tag| line.starts_with(tag)))
        .map(|line| format!("{line}\n"))
        .collect()
}

const FROM_THE_FIRST_SEGMENT: &str = "#EXT-X-START:TIME-OFFSET=0";

pub(super) fn from_its_first_segment(playlist: String) -> String {
    if playlist.contains("#EXT-X-START:") {
        return playlist;
    }
    match playlist.split_once('\n') {
        Some((head, rest)) if head.trim_end() == "#EXTM3U" => {
            format!("{head}\n{FROM_THE_FIRST_SEGMENT}\n{rest}")
        }
        _ => playlist,
    }
}

#[cfg(test)]
mod tests {
    use super::super::session::testing::PLAYLIST;
    use super::*;

    #[test]
    fn a_playlist_cut_at_a_second_starts_on_the_segment_carrying_it() {
        let cut = from_the_second(PLAYLIST, 7.0).expect("inside the playlist");

        assert_eq!(cut.first, "seg_00001.m4s");
        assert_eq!(cut.sequence, 1);
    }

    #[test]
    fn a_cut_playlist_keeps_the_header_and_names_where_it_now_begins() {
        let cut = from_the_second(PLAYLIST, 13.0).expect("inside the playlist");

        assert!(cut.playlist.starts_with("#EXTM3U\n"), "{}", cut.playlist);
        assert!(cut.playlist.contains("#EXT-X-MAP:URI=\"init.mp4\""));
        assert!(cut.playlist.contains("#EXT-X-MEDIA-SEQUENCE:2\n"));
        assert!(!cut.playlist.contains("#EXT-X-MEDIA-SEQUENCE:0"));
        assert!(!cut.playlist.contains("seg_00001.m4s"));
        assert_eq!(cut.playlist.matches("#EXTINF:").count(), 1);
    }

    #[test]
    fn a_playlist_cut_at_its_own_beginning_is_the_playlist() {
        let cut = from_the_second(PLAYLIST, 0.0).expect("inside the playlist");

        assert_eq!(cut.first, "seg_00000.m4s");
        assert_eq!(cut.playlist.matches("#EXTINF:").count(), 3);
    }

    #[test]
    fn a_second_the_playlist_has_not_reached_cuts_nothing() {
        assert!(from_the_second(PLAYLIST, 16.0).is_none());
        assert!(from_the_second("#EXTM3U\n", 0.0).is_none());
    }

    #[test]
    fn a_finished_playlist_keeps_saying_so_after_the_cut() {
        let ended = format!("{PLAYLIST}#EXT-X-ENDLIST\n");

        let cut = from_the_second(&ended, 7.0).expect("inside the playlist");

        assert!(
            cut.playlist.ends_with("#EXT-X-ENDLIST\n"),
            "{}",
            cut.playlist
        );
    }

    #[test]
    fn a_playlist_still_growing_tells_the_player_to_start_at_its_first_segment() {
        let started = from_its_first_segment(PLAYLIST.to_string());

        assert_eq!(
            started,
            PLAYLIST.replacen("#EXTM3U\n", "#EXTM3U\n#EXT-X-START:TIME-OFFSET=0\n", 1)
        );
    }

    #[test]
    fn a_finished_playlist_still_starts_at_its_first_segment() {
        let ended = format!("{PLAYLIST}#EXT-X-ENDLIST\n");

        let started = from_its_first_segment(ended);

        assert!(started.starts_with("#EXTM3U\n#EXT-X-START:TIME-OFFSET=0\n"));
        assert!(started.ends_with("#EXT-X-ENDLIST\n"));
    }

    #[test]
    fn a_cut_playlist_starts_at_the_segment_it_was_cut_on() {
        let cut = from_the_second(PLAYLIST, 7.0).expect("inside the playlist");

        let started = from_its_first_segment(cut.playlist);

        assert!(started.starts_with("#EXTM3U\n#EXT-X-START:TIME-OFFSET=0\n"));
        assert!(started.contains("#EXT-X-MEDIA-SEQUENCE:1\n"));
    }

    #[test]
    fn a_playlist_that_already_names_its_start_is_served_as_it_is() {
        let named = PLAYLIST.replacen("#EXTM3U\n", "#EXTM3U\n#EXT-X-START:TIME-OFFSET=12\n", 1);

        let started = from_its_first_segment(named.clone());

        assert_eq!(started, named);
    }

    #[test]
    fn text_that_is_not_a_playlist_is_handed_back_untouched() {
        let started = from_its_first_segment("partial".to_string());

        assert_eq!(started, "partial");
    }

    #[test]
    fn a_blank_line_is_no_segment() {
        let spaced = PLAYLIST.replace("seg_00000.m4s\n", "seg_00000.m4s\n\n");

        let cut = from_the_second(&spaced, 7.0).expect("inside the playlist");

        assert_eq!(cut.first, "seg_00001.m4s");
    }

    #[test]
    fn a_segment_that_carries_no_number_cuts_nothing() {
        let unnumbered = PLAYLIST.replace("seg_00001.m4s", "intro.m4s");

        assert!(from_the_second(&unnumbered, 7.0).is_none());
        assert!(from_the_second(&unnumbered, 13.0).is_some());
    }

    #[test]
    fn a_segment_whose_length_cannot_be_read_covers_no_second() {
        let unread = PLAYLIST.replacen("#EXTINF:6.000000,", "#EXTINF:N/A,", 1);

        let cut = from_the_second(&unread, 0.0).expect("inside the playlist");

        assert_eq!(cut.first, "seg_00001.m4s");
    }
}
