//! Where a passage is cut, by what is seen and heard there.

use super::*;

#[test]
fn a_passage_begins_and_ends_where_nothing_is_said_for_a_while() {
    let breaths = "between(t,4.7,4.94)+between(t,7.76,7.9)";
    let pauses = "between(t,3.7,4.3)+between(t,8.05,8.75)";
    let said = format!("volume=0:enable='{breaths}+{pauses}'");
    let made = film("film.mkv", &["-g", "24", "-c:a", "ac3", "-af", &said]);
    let held = packets(&made.at, PICTURE);

    let passages = heard(&made, (STEREO, 4.0), &[4.9]);

    let begins = 3.84;
    let until = begins + lasting(&passages);
    let given = packets(&written(&made, &passages), PICTURE);
    assert_eq!(looks(&given), looks(&between(&held, (begins, until))));
    assert!((8.05..8.45).contains(&until), "{until}");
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

    assert!((lasting(&passages) - 1.4).abs() < 0.041);
}

#[test]
fn a_passage_does_not_end_on_a_glimpse_of_another_shot() {
    let cut = "expr:eq(n,125)";
    let made = film("film.mkv", &["-g", "36", "-an", "-force_key_frames", cut]);

    let passages = heard(&made, (STEREO, 2.7), &[3.0]);

    let until = 2.88 + lasting(&passages);
    assert!((6.0..6.09).contains(&until), "{until}");
}

#[test]
fn a_pause_that_comes_too_late_makes_no_passage_longer() {
    let said = "volume=0:enable='between(t,5.7,6.4)'";
    let made = film("film.mkv", &["-c:a", "ac3", "-af", said]);

    let passages = heard(&made, (STEREO, 2.6), &[2.5]);

    assert!((lasting(&passages) - 2.6).abs() < 0.041);
}
