use std::sync::Arc;

use super::{Both, Head, OfFilm, OfPictures, Order, Smoothing, Way, pictures};
use crate::bits::Written;
use crate::sets::Kind;

/// The byte before a slice that others may be drawn from.
const KEPT: u8 = 0x21;

/// Decodes slices that say how much sooner their second half is and whether they are said
/// again, and nothing of how their edges are smoothed.
fn way() -> Way {
    let film = OfFilm {
        blocks: [2; 2],
        number_width: 4,
        order: Order::Told { width: 4 },
        holds: 1,
        ..OfFilm::default()
    };
    let pictures = OfPictures {
        tells_halves: true,
        may_repeat: true,
        listed: [1; 2],
        coarseness: 26,
        ..OfPictures::default()
    };
    Way {
        film: Arc::new(film),
        pictures,
        smaller: 1,
        more: 10,
    }
}

/// The head of a slice drawn from one list, said again `repeated` times, up to what it says
/// of the pictures it forgets.
fn begun(repeated: u32) -> Written {
    let mut written = Written::default();
    [0, 0, 0]
        .into_iter()
        .for_each(|number| written.small(number));
    written.number(1, 4);
    written.number(6, 4);
    written.signed(-2);
    written.small(repeated);
    written.number(0, 2);
    written
}

fn read(says: &[u8]) -> Option<Head> {
    let way = way();
    Head::read(KEPT, says, |_| Some(&way)).map(|(head, _)| head)
}

#[test]
fn a_slice_may_say_nothing_of_how_its_edges_are_smoothed() {
    let mut written = begun(0);
    written.bit(false);
    written.small(1);
    written.signed(3);

    let head = read(&written.end()).expect("a slice known here");

    assert_eq!(head.kind, Kind::One);
    assert_eq!([head.number, head.order, head.sooner], [1, 6, -2]);
    assert_eq!([head.states, head.coarseness as usize], [2, 29]);
    assert_eq!(head.smoothing, Smoothing::default());
}

#[test]
fn a_slice_said_again_is_not_known() {
    let mut written = begun(1);
    written.bit(false);
    written.small(1);
    written.signed(3);

    assert!(read(&written.end()).is_none());
}

#[test]
fn a_slice_that_ends_while_it_says_what_it_forgets_is_not_known() {
    let mut written = begun(0);
    written.bit(true);
    written.small(1);

    assert!(read(&written.end()).is_none());
}

#[test]
fn slices_drawn_from_both_sides_may_say_how_much_each_weighs() {
    let mut written = Written::default();
    [0, 0].into_iter().for_each(|number| written.small(number));
    written.number(0b10, 2);
    [0, 0, 0]
        .into_iter()
        .for_each(|number| written.small(number));
    written.number(0b001, 3);
    [0, 0, 0]
        .into_iter()
        .for_each(|number| written.signed(number));
    written.number(0b100, 3);

    let (_, set, _) = pictures::read(&written.end()).expect("a set known here");

    assert_eq!(set.both, Both::AsTold);
    assert_eq!(
        [Kind::One, Kind::Both].map(|kind| set.weighs(kind)),
        [false, true]
    );
}
