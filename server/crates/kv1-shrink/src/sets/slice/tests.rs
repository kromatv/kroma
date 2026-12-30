use std::sync::Arc;

use super::*;
use crate::sets::OfPictures;

const BEGINS_A_FILM: u8 = 20;

fn is_read(coarseness: i32) -> bool {
    let film = OfFilm {
        depth: 10,
        ..OfFilm::default()
    };
    let way = Way {
        film: Arc::new(film),
        ..Way::default()
    };
    let mut written = Written::default();
    written.bit(true);
    written.bit(false);
    written.small(0);
    written.small(2);
    written.signed(coarseness);
    Head::read(BEGINS_A_FILM, &written.end(), |_| Some(&way)).is_some()
}

#[test]
fn a_slice_is_as_coarse_as_a_film_may_be_or_is_not_read() {
    assert_eq!([-13, -12, 51, 52].map(is_read), [false, true, true, false]);
}

const DRAWN_FROM_ONE: u8 = 1;

/// One way that lets slices tell all there is, as number 5 of which they are smaller.
fn telling_all() -> Way {
    let lean = |after: i32| Lean {
        after,
        is_drawn_from: true,
    };
    let film = OfFilm {
        depth: 10,
        order_width: 8,
        leans: vec![vec![lean(-1)], vec![lean(-3)], vec![lean(-1), lean(-2)]],
        long: Some(2),
        ..OfFilm::default()
    };
    let pictures = OfPictures {
        coarseness: 26,
        listed: [1; 2],
        has_shifts_by_slice: true,
        shifts: [1, -1],
        smoothing: Smoothing {
            is_told_by_slices: true,
            is_off: true,
            more: [0; 2],
        },
        smooths_across: true,
        has_more_in_slices: true,
        ..OfPictures::default()
    };
    Way {
        film: Arc::new(film),
        pictures: Arc::new(pictures),
        smaller: [[10, 0], [10, 8]].map(|more| Smaller { number: 5, more }),
    }
}

fn telling(long: u32, is_off: bool) -> Vec<u8> {
    let mut written = Written::default();
    written.bit(true);
    [0, 1].into_iter().for_each(|number| written.small(number));
    written.number(77, 8);
    written.bit(true);
    written.number(2, 2);
    [long, 0].into_iter().for_each(|count| written.small(count));
    written.bit(false);
    written.small(0);
    [4, 2, 3]
        .into_iter()
        .for_each(|number| written.signed(number));
    [true, is_off].into_iter().for_each(|bit| written.bit(bit));
    if !is_off {
        [0, 0].into_iter().for_each(|by| written.signed(by));
        written.bit(true);
    }
    written.small(2);
    written.number(0xBEEF, 16);
    written.end()
}

#[test]
fn a_slice_that_tells_all_there_is_tells_it_again_but_for_what_means_nothing() {
    let way = telling_all();

    for (is_off, smaller) in [false, true].into_iter().zip(way.smaller) {
        let plain = telling(0, is_off);
        let read = |plain: &[u8]| Head::read(DRAWN_FROM_ONE, plain, |_| Some(&way));
        let (head, _) = read(&plain).expect("a head known here");
        let again = head.told_again((&plain, &way), (smaller, 40), &[9]);
        let (smaller, _) = read(&again).expect("a head known here");

        assert_eq!((head.order, head.kind), (Some(77), Kind::One));
        assert_eq!(head.leans, way.film.leans[2]);
        assert_eq!((head.coarseness, smaller.coarseness), (30, 40));
        assert_eq!([head.shifts, smaller.shifts], [[3, 2]; 2]);
        assert_eq!([head.body, smaller.body], [plain.len(), again.len()]);
        assert!(again.len() < plain.len());
    }
}

#[test]
fn a_slice_whose_chroma_could_not_stay_as_it_is_is_not_read() {
    let mut way = telling_all();

    let read = [14, 15].map(|more| {
        way.smaller[0].more = [more, 0];
        Head::read(DRAWN_FROM_ONE, &telling(0, true), |_| Some(&way)).is_some()
    });

    assert_eq!(read, [true, false]);
}

#[test]
fn a_slice_drawn_from_pictures_kept_for_long_is_not_read() {
    let way = telling_all();

    let read = Head::read(DRAWN_FROM_ONE, &telling(1, true), |_| Some(&way));

    assert!(read.is_none());
}
