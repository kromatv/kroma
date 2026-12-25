use super::super::naming::seg_name;
use super::*;

const HEAD: &str = "#EXTM3U\n\
    #EXT-X-VERSION:7\n\
    #EXT-X-TARGETDURATION:4\n\
    #EXT-X-MEDIA-SEQUENCE:0\n\
    #EXT-X-MAP:URI=\"init.mp4\"\n";

fn written(seconds: &[f64]) -> String {
    let segments: String = (0..)
        .zip(seconds)
        .map(|(idx, seconds)| format!("#EXTINF:{seconds:.6},\n{}\n", seg_name(idx)))
        .collect();
    format!("{HEAD}{segments}")
}

fn entries(playlist: &str) -> Vec<(f64, String)> {
    segments_of(playlist)
        .iter()
        .map(|segment| (segment.seconds, segment.name.to_string()))
        .collect()
}

fn named(entries: &[(f64, &str)]) -> Vec<(f64, String)> {
    entries
        .iter()
        .map(|(seconds, name)| (*seconds, (*name).to_string()))
        .collect()
}

#[test]
fn the_opening_is_listed_piece_by_piece_and_the_rest_a_group_at_a_time() {
    let playlist = listed(&written(&[2.0; 12]), Detail::Pieces);

    assert_eq!(
        entries(&playlist),
        named(&[
            (2.0, "seg_00000.m4s"),
            (2.0, "seg_00001.m4s"),
            (2.0, "seg_00002.m4s"),
            (6.0, "seg_00003-00005.m4s"),
            (6.0, "seg_00006-00008.m4s"),
            (6.0, "seg_00009-00011.m4s"),
        ])
    );
}

#[test]
fn a_group_still_being_written_is_not_listed() {
    let playlist = listed(&written(&[2.0; 5]), Detail::Pieces);

    assert_eq!(entries(&playlist).len(), 3);
    assert!(playlist.ends_with("seg_00002.m4s\n"), "{playlist}");
}

#[test]
fn the_end_of_the_film_is_listed_however_short_it_is() {
    let playlist = listed(
        &format!("{}#EXT-X-ENDLIST\n", written(&[2.0; 5])),
        Detail::Pieces,
    );

    assert_eq!(
        entries(&playlist).last(),
        Some(&(4.0, "seg_00003-00004.m4s".to_string()))
    );
    assert!(playlist.ends_with("\n#EXT-X-ENDLIST\n"), "{playlist}");
}

#[test]
fn an_entry_once_listed_never_changes_as_the_film_grows() {
    let lengths = [4.0, 1.0, 3.5, 2.0, 10.0, 0.5, 5.0, 2.0, 2.0, 2.0, 7.0];

    for shown in 1..lengths.len() {
        let before = entries(&listed(&written(&lengths[..shown]), Detail::Pieces));
        let after = entries(&listed(&written(&lengths[..=shown]), Detail::Pieces));

        assert_eq!(before, after[..before.len()]);
    }
}

#[test]
fn a_film_keyed_far_apart_is_listed_as_ffmpeg_cut_it() {
    let playlist = listed(&written(&[10.0, 9.6, 10.0]), Detail::Pieces);

    assert_eq!(
        entries(&playlist),
        named(&[
            (10.0, "seg_00000.m4s"),
            (9.6, "seg_00001.m4s"),
            (10.0, "seg_00002.m4s"),
        ])
    );
}

#[test]
fn a_group_never_joins_more_than_one_name_may_ask_for() {
    let mut lengths = vec![6.0];
    lengths.extend([0.04; MOST_JOINED + 1]);

    let playlist = listed(&written(&lengths), Detail::Pieces);

    assert_eq!(entries(&playlist).len(), 2);
    assert!(
        playlist.ends_with(&format!("seg_00001-{MOST_JOINED:05}.m4s\n")),
        "{playlist}"
    );
}

#[test]
fn the_header_is_kept_with_a_target_no_entry_outlasts() {
    let short = listed(&written(&[2.0, 2.0, 2.0]), Detail::Pieces);
    let long = listed(&written(&[2.0, 4.0, 5.0, 4.2]), Detail::Pieces);

    assert!(short.starts_with(&HEAD.replace("DURATION:4", "DURATION:6")));
    assert!(long.starts_with(&HEAD.replace("DURATION:4", "DURATION:10")));
}

#[test]
fn a_target_ffmpeg_wrote_longer_than_any_entry_stands() {
    let playlist = listed(
        &written(&[2.0; 3]).replace("DURATION:4", "DURATION:12"),
        Detail::Pieces,
    );

    assert!(playlist.contains("#EXT-X-TARGETDURATION:12\n"));
}

#[test]
fn a_playlist_with_nothing_in_it_yet_is_only_its_header() {
    assert_eq!(listed(HEAD, Detail::Pieces), HEAD.replace("DURATION:4", "DURATION:6"));
}

#[test]
fn the_opening_is_there_once_six_seconds_or_the_whole_film_is() {
    assert!(!has_its_opening(HEAD));
    assert!(!has_its_opening(&written(&[2.0, 2.0])));
    assert!(has_its_opening(&written(&[2.0, 2.0, 2.0])));
    assert!(has_its_opening(&format!(
        "{}#EXT-X-ENDLIST\n",
        written(&[2.0])
    )));
}

#[test]
fn the_first_four_seconds_can_be_listed_in_parts_and_the_rest_as_it_was() {
    let written = written(&[1.0; 12]);

    let parts = entries(&listed(&written, Detail::Parts));

    let whole = entries(&listed(&written, Detail::Pieces));
    assert_eq!(
        parts[..4],
        named(&[
            (0.5, "seg_00000.0of2.m4s"),
            (0.5, "seg_00000.1of2.m4s"),
            (0.5, "seg_00001.0of2.m4s"),
            (0.5, "seg_00001.1of2.m4s"),
        ])
    );
    assert_eq!(parts[8..], whole[4..]);
}

#[test]
fn a_playlist_in_parts_does_not_say_that_each_begins_on_a_keyframe() {
    let written = written(&[2.0; 3]).replace("#EXT-X-MAP", "#EXT-X-INDEPENDENT-SEGMENTS\n#EXT-X-MAP");

    let pieces = listed(&written, Detail::Pieces);
    let parts = listed(&written, Detail::Parts);

    assert!(pieces.contains(INDEPENDENT));
    assert!(!parts.contains(INDEPENDENT));
    assert!(parts.contains("#EXT-X-MAP:URI=\"init.mp4\""));
}

fn half_seconds() -> String {
    written(&[0.5; 9])
}

#[test]
fn what_comes_after_the_prelude_goes_on_where_it_ends() {
    let listed = entries(&listed_after(&half_seconds(), &written(&[10.4, 10.0])));

    assert_eq!(listed[0], (0.5, "prelude_00000.m4s".to_string()));
    assert_eq!(listed[7], (0.5, "prelude_00007.m4s".to_string()));
    assert_eq!(
        listed[8..],
        named(&[
            (1.6, "seg_00000.0of4.rest.m4s"),
            (1.6, "seg_00000.1of4.rest.m4s"),
            (1.6, "seg_00000.2of4.rest.m4s"),
            (1.6, "seg_00000.3of4.rest.m4s"),
            (10.0, "seg_00001.m4s"),
        ])
    );
}

#[test]
fn a_segment_that_ends_with_the_prelude_is_not_listed_after_it() {
    let listed = entries(&listed_after(&half_seconds(), &written(&[2.0; 7])));

    assert_eq!(
        listed[8..],
        named(&[
            (2.0, "seg_00002.0of1.rest.m4s"),
            (6.0, "seg_00003-00005.m4s"),
        ])
    );
}

#[test]
fn what_is_listed_after_the_prelude_never_changes_as_the_film_grows() {
    let seconds = [2.5, 3.0, 1.0, 9.0, 2.0, 2.0, 2.0];
    let listed = |count: usize| entries(&listed_after(&half_seconds(), &written(&seconds[..count])));

    let all = listed(seconds.len());

    for count in 0..seconds.len() {
        let so_far = listed(count);
        assert_eq!(so_far, all[..so_far.len()], "{count} segments in");
    }
}

#[test]
fn the_prelude_alone_is_listed_with_the_header_of_a_whole_playlist() {
    let written = HEAD.replace("DURATION:4", "DURATION:1") + "#EXT-X-INDEPENDENT-SEGMENTS\n";

    let listed = listed_after(&half_seconds(), &written);

    assert_eq!(entries(&listed).len(), 8);
    assert!(listed.contains("#EXT-X-TARGETDURATION:6\n"), "{listed}");
    assert!(!listed.contains(INDEPENDENT), "{listed}");
}

#[test]
fn a_film_that_ends_after_the_prelude_says_so() {
    let listed = listed_after(&half_seconds(), &(written(&[4.0, 1.0]) + END));

    assert!(listed.ends_with("seg_00001.0of1.rest.m4s\n#EXT-X-ENDLIST\n"), "{listed}");
}

#[test]
fn a_stock_is_twelve_seconds_of_film_a_player_is_told_of() {
    assert!(has_its_stock(&written(&[2.0; 6]), 0.0));
    assert!(!has_its_stock(&written(&[2.0; 5]), 0.0));
}

#[test]
fn film_written_and_not_listed_yet_is_no_stock() {
    let half_a_group_more = written(&[4.0, 4.0, 4.0, 5.0]);

    assert!(!has_its_stock(&half_a_group_more, 4.0));
}

#[test]
fn a_stock_is_listed_with_no_film_past_it() {
    let playlist = listed(&written(&[4.0; 5]), Detail::Stocked);

    assert_eq!(
        entries(&playlist),
        named(&[
            (8.0, "seg_00000-00001.m4s"),
            (4.0, "seg_00002.m4s"),
            (8.0, "seg_00003-00004.m4s"),
        ])
    );
}

#[test]
fn a_stock_is_counted_past_what_the_player_skips() {
    assert!(!has_its_stock(&written(&[2.0; 6]), 1.0));
    assert!(has_its_stock(&written(&[2.0; 9]), 1.0));
}

#[test]
fn the_whole_of_a_short_film_is_a_stock() {
    let ended = format!("{}#EXT-X-ENDLIST\n", written(&[2.0]));

    assert!(has_its_stock(&ended, 0.0));
}
