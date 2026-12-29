use super::super::leading::testing::{
    Picture, fragment, key, picture, picture_bytes, shown, sound_bytes, sounds,
};
use super::*;

const SCENE: [Picture; 6] = [
    key(500, 0),
    picture(500, 0),
    picture(500, 0),
    picture(500, 0),
    picture(500, 0),
    picture(500, 0),
];

fn prelude_of(name: &str, pieces: &[Vec<u8>]) -> (Prelude, kroma_testing::TempDir) {
    let dir = kroma_testing::temp_dir(name);
    let prelude = Prelude::beside(&Shelf::Folder(dir.path().to_path_buf()));
    std::fs::create_dir_all(dir.path().join(DIR)).expect("make the folder");
    for (idx, piece) in (0..).zip(pieces) {
        std::fs::write(dir.path().join(DIR).join(seg_name(idx)), piece).expect("write a piece");
    }
    (prelude, dir)
}

fn payloads(segment: &[u8]) -> Vec<Vec<u8>> {
    shown(segment)
        .into_iter()
        .map(|shown| shown.payload)
        .collect()
}

#[tokio::test]
async fn what_a_segment_holds_past_the_prelude_repeats_nothing_and_misses_nothing() {
    let scene = fragment(1, &SCENE);
    let pieces: Vec<_> = Part::all(0, 1.5, 0.5)
        .take(2)
        .map(|part| part.out_of(&scene))
        .collect();
    let (prelude, _dir) = prelude_of("hls-prelude-rest", &pieces);

    let rest = prelude.rest_of(scene).await;

    assert_eq!(payloads(&rest), [picture_bytes(4), picture_bytes(5)]);
    assert_eq!(sounds(&rest), [sound_bytes(2)]);
}

#[tokio::test]
async fn a_track_the_prelude_has_nothing_of_is_whole_in_the_rest() {
    let scene = fragment(1, &SCENE);
    let silent = excerpt(&scene, |moment| moment.track == 1 && moment.at < 1000).expect("pictures");
    let (prelude, _dir) = prelude_of("hls-prelude-silent", &[silent]);

    let rest = prelude.rest_of(scene).await;

    assert_eq!(payloads(&rest).len(), 4);
    assert_eq!(sounds(&rest), (0..3).map(sound_bytes).collect::<Vec<_>>());
}

#[tokio::test]
async fn a_segment_wholly_in_the_prelude_leaves_nothing() {
    let scene = fragment(1, &SCENE);
    let (prelude, _dir) = prelude_of("hls-prelude-all", std::slice::from_ref(&scene));

    let rest = prelude.rest_of(scene).await;

    assert!(rest.is_empty());
}

#[test]
fn a_name_says_which_piece_or_which_part_of_the_rest_it_is() {
    let part = Part::all(3, 6.4, 2.0).nth(1).expect("a second part");

    assert_eq!(piece_of("prelude_00007.m4s"), Some(7));
    assert_eq!(rest_name(part), "seg_00003.1of4.rest.m4s");
    assert_eq!(rest_named("seg_00003.1of4.rest.m4s"), Some(part));
}

#[test]
fn a_name_of_ffmpeg_s_own_is_neither_a_piece_nor_the_rest() {
    for name in ["seg_00003.m4s", "seg_00003.1of4.m4s", "init.mp4"] {
        assert_eq!(piece_of(name), None, "{name}");
        assert_eq!(rest_named(name), None, "{name}");
    }
}

#[test]
fn a_prelude_is_eight_pieces_and_what_ffmpeg_wrote_past_them_is_left_out() {
    let written = |count: u64| -> String {
        (0..count)
            .map(|idx| format!("#EXTINF:0.500000,\n{}\n", seg_name(idx)))
            .collect()
    };

    let listed = pieces(&written(9));

    assert!(!is_whole(&written(7)));
    assert!(is_whole(&written(8)));
    assert_eq!(listed.len(), 8);
    assert_eq!(listed[7], (0.5, "prelude_00007.m4s".to_string()));
}

#[test]
fn a_prelude_is_written_until_a_little_past_its_last_piece() {
    assert_eq!(written_until(0.0), 4.6);
    assert_eq!(written_until(62.5), 67.1);
}
