use super::{Head, OfFilm, Order, Orders};
use crate::sets::Kind;

const FILM: OfFilm = OfFilm {
    blocks: [1; 2],
    number_width: 4,
    order: Order::Told { width: 6 },
    holds: 3,
    may_be_halves: false,
    takes_corners: true,
};

/// The pictures shown at `places`, all of them kept.
fn after(places: &[i32]) -> Orders {
    let mut orders = Orders::default();
    for (number, order) in places.iter().enumerate() {
        let mut head = Head::default();
        [head.is_anew, head.is_kept] = [number == 0, true];
        [head.number, head.order] = [number as i32, *order];
        let place = orders.next(&head, &FILM).expect("a place");
        orders.pass((&head, &FILM), place).expect("room for it");
    }
    orders
}

/// Both lists of a picture at `order` that is drawn from `count` pictures of each.
fn lists(orders: &Orders, count: usize, order: i32) -> [Vec<Option<i32>>; 2] {
    let mut head = Head::default();
    (head.kind, head.counts) = (Kind::Both, [count; 2]);
    orders.lists((&head, &FILM), order)
}

#[test]
fn both_lists_begin_with_the_nearest_picture_on_their_side() {
    let [first, second] = lists(&after(&[0, 8, 4]), 3, 6);

    assert_eq!(first, [Some(4), Some(0), Some(8)]);
    assert_eq!(second, [Some(8), Some(4), Some(0)]);
}

#[test]
fn two_lists_that_would_be_the_same_begin_with_another_picture() {
    let [first, second] = lists(&after(&[0, 4]), 2, 6);

    assert_eq!(first, [Some(4), Some(0)]);
    assert_eq!(second, [Some(0), Some(4)]);
}
