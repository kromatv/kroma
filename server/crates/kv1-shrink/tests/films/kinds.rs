use crate::support::{MOVING, film, units_of};

/// How close to the film the worst of its pictures may come, in decibels.
const FARTHEST: f64 = 28.0;
/// How much of that may be lost from the first picture to the last.
const LOST: f64 = 2.0;

/// Makes `picture`, coded in `format` as `told`, smaller: every picture is still
/// shown, and none strays from the film.
fn stays_close((picture, format): (&str, &str), told: &str) {
    let made = film(picture, format, told);

    let smaller = made.smaller().expect("a film known here");

    let close = made.closeness(&smaller);
    let farthest = close.iter().copied().fold(f64::MAX, f64::min);
    let share = smaller.bytes() as f64 / made.bytes() as f64;
    assert!(share < 0.82, "{told}: {share:.2} of it is left");
    assert!(farthest > FARTHEST, "{told}: {farthest:.1} dB");
    assert!(close[0] - farthest < LOST, "{told}: {close:.1?}");
}

const TEN_BITS: (&str, &str) = (MOVING, "yuv420p10le");
const EIGHT_BITS: (&str, &str) = (MOVING, "yuv420p");

#[test]
fn a_film_of_ten_bits() {
    stays_close(TEN_BITS, "preset=medium");
}

#[test]
fn a_film_of_eight_bits() {
    stays_close(EIGHT_BITS, "no-sao=1:no-deblock=1");
}

#[test]
fn a_film_in_small_trees() {
    stays_close(TEN_BITS, "ctu=16:min-cu-size=8");
}

#[test]
fn a_film_whose_blocks_are_cut_in_every_way() {
    stays_close(
        TEN_BITS,
        "ctu=32:rect=1:amp=1:tskip=1:tu-inter-depth=4:tu-intra-depth=4",
    );
}

#[test]
fn a_film_of_several_slices_a_picture() {
    let made = film(MOVING, "yuv420p10le", "slices=3");
    let slices = units_of(&made.pictures[0]).into_iter();
    let slices = slices.filter(|unit| crate::support::kind(unit) < 32);

    assert!(slices.count() > 1);
    stays_close(TEN_BITS, "slices=3");
}

#[test]
fn a_film_whose_rows_are_read_apart() {
    stays_close(EIGHT_BITS, "wpp=1:pools=2:frame-threads=2:ctu=16");
}

#[test]
fn a_film_that_hides_no_sign_and_takes_no_vector_from_other_pictures() {
    stays_close(
        EIGHT_BITS,
        "wpp=0:no-signhide=1:no-temporal-mvp=1:max-merge=1",
    );
}

#[test]
fn a_film_without_pictures_drawn_from_both_sides() {
    stays_close(TEN_BITS, "bframes=0:crqpoffs=4:cbqpoffs=-3");
}

#[test]
fn a_film_drawn_from_many_pictures() {
    stays_close(
        TEN_BITS,
        "ref=5:b-pyramid=1:bframes=8:b-adapt=0:max-merge=5:me=star:subme=5",
    );
}

#[test]
fn a_film_that_fades() {
    let fading = format!("{MOVING},fade=out:0:24");

    stays_close((&fading, "yuv420p10le"), "weightp=1:weightb=1:ref=3");
}

#[test]
fn a_film_whose_key_pictures_open_what_follows() {
    stays_close(
        TEN_BITS,
        "keyint=8:min-keyint=8:open-gop=1:bframes=3:b-adapt=0",
    );
}

#[test]
fn a_film_that_begins_anew_often() {
    stays_close(TEN_BITS, "keyint=6:min-keyint=6:no-open-gop=1:scenecut=0");
}

#[test]
fn a_film_coded_finely() {
    let made = film(MOVING, "yuv420p10le", "crf=8:rdoq-level=0");

    let smaller = made.smaller().expect("a film known here");

    let farthest = made
        .closeness(&smaller)
        .into_iter()
        .fold(f64::MAX, f64::min);
    assert!(farthest > 36.0, "{farthest:.1} dB");
    assert!(smaller.bytes() * 5 < made.bytes() * 3);
}

#[test]
fn a_film_whose_blocks_say_how_coarse_they_are() {
    stays_close(TEN_BITS, "aq-mode=3:aq-strength=2:qg-size=8:ctu=64");
}

#[test]
fn a_film_one_tree_wide_whose_rows_are_read_apart() {
    let made = film(
        "testsrc2=size=64x192:rate=24:duration=1",
        "yuv420p10le",
        "wpp=1:ctu=64",
    );

    let smaller = made.smaller().expect("a film known here");

    assert!(smaller.bytes() < made.bytes());
}

#[test]
fn a_film_whose_scene_changes_between_two_key_pictures() {
    let made = film(
        "color=black:size=208x144:rate=24:duration=1,\
         drawbox=w=100:h=70:color=white:t=fill,negate=enable=gte(n\\,8)",
        "yuv420p10le",
        "bframes=2:b-adapt=0:scenecut=0:ctu=64",
    );

    let smaller = made.smaller().expect("a film known here");

    let close = made.closeness(&smaller);
    assert!(close.iter().all(|decibels| *decibels > 40.0), "{close:.1?}");
}

#[test]
fn a_film_that_shows_something_new_in_each_picture() {
    let made = film(
        "color=gray:size=208x144:rate=24:duration=1,noise=alls=60:allf=t",
        "yuv420p10le",
        "bframes=0:scenecut=0:ctu=32:tu-intra-depth=4:crf=16:rd=6",
    );

    let smaller = made.smaller().expect("a film known here");

    let close = made.closeness(&smaller);
    assert!(smaller.bytes() * 5 < made.bytes() * 4);
    assert!(close.iter().all(|decibels| *decibels > 27.0), "{close:.1?}");
}
