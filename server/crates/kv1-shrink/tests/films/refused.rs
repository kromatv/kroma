use kv1_shrink::{Effort, Room};

use crate::support::{Codec, Film, MOVING, film, film_of_h264, units_of};

fn known() -> Film {
    film(MOVING, "yuv420p10le", "bframes=0:keyint=12")
}

/// One of each codec.
fn both() -> [Film; 2] {
    let told = "bframes=0:keyint=12:scenecut=0";
    [known(), film_of_h264(MOVING, "yuv420p", told)]
}

#[test]
fn a_film_coded_in_a_way_that_is_not_known_is_left_as_it_is() {
    let told = [
        ("yuv420p10le", "constrained-intra=1"),
        ("yuv420p10le", "scaling-list=default"),
        ("yuv420p10le", "lossless=1"),
        ("yuv422p10le", "preset=medium"),
        ("yuv444p", "preset=medium"),
    ];

    for (format, told) in told {
        let made = film(MOVING, format, told);

        assert!(made.smaller().is_none(), "{format} {told}");
    }
}

#[test]
fn a_film_of_h264_coded_in_a_way_that_is_not_known_is_left_as_it_is() {
    let told = [
        ("yuv420p", "cabac=0"),
        ("yuv420p", "constrained-intra=1"),
        ("yuv420p", "cqm=jvt"),
        ("yuv420p", "tff=1"),
        ("yuv420p", "qp=0"),
        ("yuv420p10le", "preset=medium"),
        ("yuv422p", "preset=medium"),
        ("yuv444p", "preset=medium"),
    ];

    for (format, told) in told {
        let made = film_of_h264(MOVING, format, told);

        assert!(made.smaller().is_none(), "{format} {told}");
    }
}

#[test]
fn what_is_no_record_is_refused() {
    for Film { codec, record, .. } in both() {
        for len in [0, 5, 21, 22, 23, record.len() - 5] {
            assert!(
                codec.shrinker(&record[..len]).is_none(),
                "{len} bytes of it"
            );
        }
    }
}

#[test]
fn a_run_begins_with_a_picture_that_needs_none_before_it() {
    for made in both() {
        let shrinker = made.shrinker().expect("a film known here");
        let pictures = made.pictures();

        let from_the_second = shrinker.shrink((&mut Room::default(), Effort::More), &pictures[1..]);

        assert!(from_the_second.is_none());
        assert!(!shrinker.knows(&pictures[1..]));
        assert!(shrinker.knows(&pictures));
    }
}

/// The first picture of `made`, whose slice says what `other` makes of what it said.
fn with_another_slice(made: &Film, other: impl Fn(&[u8]) -> Vec<u8>) -> Vec<u8> {
    let mut picture = Vec::new();
    for unit in units_of(&made.pictures[0]) {
        let told = if made.codec.is_slice(unit) {
            other(unit)
        } else {
            unit.to_vec()
        };
        picture.extend((told.len() as u32).to_be_bytes());
        picture.extend(told);
    }
    picture
}

#[test]
fn a_picture_cut_short_is_not_made_smaller() {
    for made in both() {
        let shrinker = made.shrinker().expect("a film known here");
        let picture = with_another_slice(&made, |unit| unit[..unit.len() / 2].to_vec());
        let whole = &made.pictures[0];

        let smaller = shrinker.shrink((&mut Room::default(), Effort::More), &[&picture]);
        let short_of_a_unit = shrinker.shrink(
            (&mut Room::default(), Effort::More),
            &[&whole[..whole.len() - 1]],
        );

        assert!(smaller.is_none());
        assert!(short_of_a_unit.is_none());
    }
}

#[test]
fn a_picture_decoded_by_sets_the_file_does_not_name_is_left_as_it_is() {
    let others = [
        film(MOVING, "yuv420p10le", "ctu=16"),
        film_of_h264(MOVING, "yuv420p", "ref=5"),
    ];
    for (made, other) in both().iter().zip(others) {
        let shrinker = made.shrinker().expect("a film known here");

        let smaller = shrinker.shrink((&mut Room::default(), Effort::More), &other.pictures());

        assert!(smaller.is_none());
    }
}

#[test]
fn both_the_film_and_its_smaller_pictures_are_read_by_the_same_record() {
    let made = film(
        MOVING,
        "yuv420p10le",
        "keyint=12:min-keyint=12:no-open-gop=1",
    );
    let mut mixed = made.smaller().expect("a film known here");
    mixed.pictures[12..].clone_from_slice(&made.pictures[12..]);

    let close = made.closeness(&mixed);

    assert!(close[..12].iter().all(|decibels| *decibels < 60.0));
    assert!(close[12..].iter().all(|decibels| *decibels > 60.0));
}

#[test]
fn a_slice_that_never_ends_is_not_made_smaller() {
    const HEAD: usize = 24;
    for made in both() {
        let shrinker = made.shrinker().expect("a film known here");
        for filling in [0x5A, 0, 0xFF] {
            let endless =
                with_another_slice(&made, |unit| [&unit[..HEAD], &[filling; 4000]].concat());

            assert!(
                shrinker
                    .shrink((&mut Room::default(), Effort::More), &[&endless])
                    .is_none()
            );
        }
    }
}

#[test]
fn a_record_that_says_two_things_by_one_number_is_refused() {
    let one = known();
    let other = film(MOVING, "yuv420p10le", "bframes=0:keyint=12:cbqpoffs=2");
    let larger = film(MOVING, "yuv420p10le", "bframes=0:keyint=12:ctu=16");
    let refused = |other: &Film| {
        let pictures = [&one.pictures[0], &other.pictures[0]];
        let units = pictures.map(|picture| units_of(picture)).concat();
        Codec::H265.shrinker(&Codec::H265.record(&units)).is_none()
    };

    assert!(!refused(&one));
    assert!(refused(&other));
    assert!(refused(&larger));
}

#[test]
fn slices_of_one_picture_that_are_drawn_from_others_are_left_as_they_are() {
    let told = |pictures: u32| format!("bframes=0:keyint=12:slices=2:ref={pictures}");
    let [made, other] = [4, 1].map(|count| film(MOVING, "yuv420p10le", &told(count)));
    let shrinker = made.shrinker().expect("a film known here");
    let mut pictures = made.pictures.clone();
    let mixed = units_of(&made.pictures[5]);
    let last = units_of(&other.pictures[5]);
    let units = mixed[..mixed.len() - 1].iter().chain(last.last());
    pictures[5] = units
        .flat_map(|unit| [&(unit.len() as u32).to_be_bytes()[..], unit].concat())
        .collect();
    let pictures: Vec<&[u8]> = pictures.iter().map(Vec::as_slice).collect();

    assert!(
        shrinker
            .shrink((&mut Room::default(), Effort::More), &pictures[..5])
            .is_some()
    );
    assert!(shrinker.knows(&pictures[..7]));
    assert!(
        shrinker
            .shrink((&mut Room::default(), Effort::More), &pictures[..7])
            .is_none()
    );
}
