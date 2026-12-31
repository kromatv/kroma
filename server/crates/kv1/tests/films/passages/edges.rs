//! Where a passage is cut, by what is seen and heard there.

use super::*;

#[test]
fn a_passage_begins_and_ends_where_nothing_is_said() {
    let said = "volume=0:enable='between(t,3.7,4.3)+between(t,7.6,8.3)'";
    let made = film("film.mkv", &["-g", "24", "-c:a", "ac3", "-af", said]);
    let held = packets(&made.at, PICTURE);

    let passages = heard(&made, (STEREO, 4.0), &[4.9]);

    let begins = 3.84;
    let until = begins + lasting(&passages);
    let given = packets(&written(&made, &passages), PICTURE);
    assert_eq!(looks(&given), looks(&between(&held, (begins, until))));
    assert!((7.6..8.0).contains(&until), "{until}");
}

#[test]
fn a_passage_begins_and_ends_on_a_cut_rather_than_near_one() {
    let cuts = "expr:eq(n,125)+eq(n,225)";
    let made = film("film.mkv", &["-g", "36", "-an", "-force_key_frames", cuts]);
    let held = packets(&made.at, PICTURE);

    let passages = heard(&made, (STEREO, 3.6), &[6.5]);

    let given = packets(&written(&made, &passages), PICTURE);
    assert_eq!(looks(&given), looks(&between(&held, (5.0, 9.0))));
}

#[test]
fn a_cut_long_before_a_passage_ends_does_not_move_its_end() {
    let cut = "expr:eq(n,110)";
    let made = film("film.mkv", &["-g", "36", "-an", "-force_key_frames", cut]);

    let passages = heard(&made, (STEREO, 1.4), &[4.35]);

    assert!(
        (lasting(&passages) - 1.4).abs() < 0.041,
        "{}",
        lasting(&passages)
    );
}
