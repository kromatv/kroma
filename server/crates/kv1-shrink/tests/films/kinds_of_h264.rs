use crate::support::{Film, MOVING, film_of_h264, units_of};

fn made(told: &str) -> Film {
    film_of_h264(MOVING, "yuv420p", told)
}

/// Makes a film that is coded by x264 as `told` smaller.
fn stays_close(told: &str) {
    made(told).stays_close(told);
}

#[test]
fn a_film_as_it_is_mostly_coded() {
    stays_close("8x8dct=1:ref=3:bframes=3:weightp=2");
}

#[test]
fn a_film_without_squares_of_eight() {
    stays_close("8x8dct=0");
    stays_close("8x8dct=0:chroma-qp-offset=3:bframes=0");
}

#[test]
fn a_film_whose_squares_are_cut_in_every_way() {
    stays_close("partitions=all:me=umh:subme=9:trellis=2:ref=4:bframes=3:b-adapt=0");
}

#[test]
fn a_film_without_pictures_drawn_from_both_sides() {
    stays_close("bframes=0:partitions=all:ref=2");
}

#[test]
fn a_film_whose_pictures_drawn_from_both_sides_take_their_vectors_from_others() {
    stays_close("direct=temporal:bframes=3:b-adapt=0:weightb=1");
}

#[test]
fn a_film_whose_pictures_drawn_from_both_sides_take_their_vectors_from_beside() {
    stays_close("direct=spatial:bframes=3:b-adapt=0:weightb=0:partitions=all");
}

#[test]
fn a_film_drawn_from_many_pictures() {
    stays_close("ref=16:b-pyramid=normal:bframes=8:b-adapt=0:level=5.1");
}

#[test]
fn a_film_of_several_slices_a_picture() {
    let made = made("slices=3");
    let slices = units_of(&made.pictures[0]).into_iter();

    let slices = slices.filter(|unit| made.codec.is_slice(unit));

    assert!(slices.count() > 1);
    made.stays_close("slices=3");
}

#[test]
fn a_film_whose_edges_are_smoothed_more_or_not_at_all() {
    stays_close("deblock=6,6");
    stays_close("no-deblock=1:bframes=0");
}

#[test]
fn a_film_that_fades() {
    let fading = format!("{MOVING},fade=out:0:24");
    let told = "weightp=2:weightb=1:ref=3";

    film_of_h264(&fading, "yuv420p", told).stays_close(told);
}

#[test]
fn a_film_that_begins_anew_often() {
    stays_close("keyint=6:min-keyint=6:scenecut=0");
    stays_close("keyint=8:min-keyint=8:open-gop=1:bframes=3:b-adapt=0");
}

#[test]
fn a_film_whose_squares_say_how_coarse_they_are() {
    stays_close("aq-mode=3:aq-strength=2");
}

#[test]
fn a_film_one_square_wide() {
    let made = film_of_h264(
        "testsrc2=size=16x192:rate=24:duration=1",
        "yuv420p",
        "bframes=2",
    );

    let smaller = made.smaller().expect("a film known here");

    assert!(smaller.bytes() < made.bytes());
}

#[test]
fn a_film_coded_finely() {
    let made = made("crf=8:trellis=0");

    let smaller = made.smaller().expect("a film known here");

    let farthest = made.closeness(&smaller);
    let farthest = farthest.into_iter().fold(f64::MAX, f64::min);
    assert!(farthest > 33.0, "{farthest:.1} dB");
    assert!(smaller.bytes() * 5 < made.bytes() * 4);
}

#[test]
fn a_film_that_shows_something_new_in_each_picture() {
    let made = film_of_h264(
        "color=gray:size=208x144:rate=24:duration=1,noise=alls=60:allf=t",
        "yuv420p",
        "bframes=0:scenecut=0:crf=16:partitions=all:keyint=250",
    );

    let smaller = made.smaller().expect("a film known here");

    let close = made.closeness(&smaller);
    assert!(smaller.bytes() * 5 < made.bytes() * 4);
    assert!(close.iter().all(|decibels| *decibels > 22.0), "{close:.1?}");
}

#[test]
fn a_film_nearly_as_coarse_as_there_are_keeps_its_colors() {
    for told in ["qp=46:ipratio=1:pbratio=1", "qp=46:chroma-qp-offset=12"] {
        let made = made(told);

        let smaller = made.smaller().expect("a film known here");

        let apart = made.colors_apart(&smaller);
        assert!(apart.iter().all(|apart| apart.abs() < 2.0), "{apart:.2?}");
    }
}

/// The set of a film, of a kind that says nothing of its colors, whose last flag but those
/// of its shape is turned: vectors are then taken from every part of another picture, not
/// from its corners alone.
fn taking_every_vector(set: &[u8]) -> Vec<u8> {
    const BEGINS: usize = 32;
    let is_set = |at: usize| set[at / 8] >> (7 - at % 8) & 1 == 1;
    let after_small = |at: usize| {
        let width = (at..).take_while(|at| !is_set(*at)).count();
        at + 2 * width + 1
    };
    let numbers = |at, count| (0..count).fold(at, |at, _| after_small(at));
    let after_order = numbers(BEGINS, 2);
    let after_kept = numbers(after_order, if is_set(after_order) { 3 } else { 2 });
    let flag = numbers(after_kept + 1, 2) + 1;
    assert!(is_set(flag - 1) && is_set(flag));
    let mut turned = set.to_vec();
    turned[flag / 8] ^= 1 << (7 - flag % 8);
    turned
}

fn replaced(bytes: &mut [u8], (was, is): (&[u8], &[u8])) {
    let begins = |at: &usize| bytes[*at..].starts_with(was);
    for at in (0..bytes.len()).filter(begins).collect::<Vec<_>>() {
        bytes[at..at + is.len()].copy_from_slice(is);
    }
}

#[test]
fn a_film_that_takes_vectors_from_every_part_of_another_picture() {
    for told in ["direct=temporal", "direct=spatial"] {
        let mut made = made(&format!(
            "8x8dct=0:bframes=3:b-adapt=0:partitions=all:{told}"
        ));
        let units = units_of(&made.pictures[0]).into_iter();
        let was = units
            .map(<[u8]>::to_vec)
            .find(|unit| made.codec.kind(unit) == 7);
        let was = was.expect("the set of the film");
        let is = taking_every_vector(&was);
        for bytes in made.pictures.iter_mut().chain([&mut made.record]) {
            replaced(bytes, (&was, &is));
        }

        made.stays_close(told);
    }
}
