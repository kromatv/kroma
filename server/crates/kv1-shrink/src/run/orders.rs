use std::ops::{Range, RangeInclusive};

use super::picture::kind;
use crate::sets::{Head, Way};

/// The kinds of pictures a run may begin with.
const BEGIN: Range<u8> = 16..24;
/// The kinds of units after which a film begins anew.
const ENDS: RangeInclusive<u8> = 36..=37;
/// The kinds of pictures others do not tell their places by: those that lead one a film
/// may begin with, and those up to the last one none of their layer is drawn from.
const LEADING: RangeInclusive<u8> = 6..=9;
const LAST_SPARE: u8 = 14;

/// The place among those shown of the last picture others tell theirs by.
pub(super) struct Orders {
    last: i32,
    is_new: bool,
}

impl Orders {
    pub(super) fn new() -> Self {
        Self {
            last: 0,
            is_new: true,
        }
    }

    /// The place of the picture whose first slice is `unit`. `None` where it needs one
    /// that is not there.
    pub(super) fn next(&mut self, unit: &[u8], (head, way): (&Head, &Way)) -> Option<i32> {
        let kind = kind(unit)?;
        if self.is_new && !BEGIN.contains(&kind) {
            return None;
        }
        let order = self.place(head.order.map(|low| low as i32), 1 << way.film.order_width);
        let is_spare = kind <= LAST_SPARE && kind % 2 == 0;
        let is_lowest = unit.get(1)? & 7 == 1;
        if is_lowest && !is_spare && !LEADING.contains(&kind) {
            self.last = order;
        }
        self.is_new = false;
        Some(order)
    }

    /// Says that the film begins anew after a picture that holds a unit of `kind`, where
    /// one says so.
    pub(super) fn pass(&mut self, kind: Option<u8>) {
        self.is_new |= kind.is_some_and(|kind| ENDS.contains(&kind));
    }

    // The place whose lowest bits, of so many values, are `low`.
    fn place(&self, low: Option<i32>, values: i32) -> i32 {
        let Some(low) = low else {
            return 0;
        };
        if self.is_new {
            return low;
        }
        let ahead = (low - self.last).rem_euclid(values);
        self.last + ahead - if ahead >= values / 2 { values } else { 0 }
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use super::*;
    use crate::sets::OfFilm;

    const LAST_OF_ALL: u8 = 1;
    const SPARE: u8 = 0;
    const LEADING_ONE: u8 = 9;
    const ANEW: u8 = 19;
    const OPEN: u8 = 21;

    fn way() -> Way {
        Way {
            film: Arc::new(OfFilm {
                order_width: 4,
                ..OfFilm::default()
            }),
            pictures: Arc::default(),
            smaller: 1,
        }
    }

    fn next(orders: &mut Orders, kind: u8, low: Option<u32>) -> Option<i32> {
        let mut head = Head::default();
        head.order = low;
        orders.next(&[kind << 1, 1], (&head, &way()))
    }

    #[test]
    fn places_go_on_past_the_most_their_lowest_bits_tell() {
        let mut orders = Orders::new();
        let all = [
            (ANEW, None),
            (LAST_OF_ALL, Some(6)),
            (LAST_OF_ALL, Some(12)),
            (LAST_OF_ALL, Some(2)),
            (LAST_OF_ALL, Some(15)),
        ];

        let places = all.map(|(kind, low)| next(&mut orders, kind, low));

        assert_eq!(places, [0, 6, 12, 18, 15].map(Some));
    }

    #[test]
    fn no_place_is_told_from_a_picture_that_may_be_left_out() {
        for kind in [SPARE, LEADING_ONE] {
            let mut orders = Orders::new();
            next(&mut orders, ANEW, None);
            next(&mut orders, LAST_OF_ALL, Some(4));

            next(&mut orders, kind, Some(11));

            assert_eq!(next(&mut orders, LAST_OF_ALL, Some(13)), Some(-3));
        }
    }

    #[test]
    fn a_run_begins_with_a_picture_that_needs_none_before() {
        let mut orders = Orders::new();

        assert_eq!(next(&mut orders, LAST_OF_ALL, Some(3)), None);
        assert_eq!(next(&mut orders, OPEN, Some(9)), Some(9));
        assert_eq!(next(&mut orders, LAST_OF_ALL, Some(0)), Some(16));
    }

    #[test]
    fn places_are_told_anew_after_the_end_of_a_film() {
        let mut orders = Orders::new();
        next(&mut orders, OPEN, Some(9));

        orders.pass(Some(LAST_OF_ALL));
        orders.pass(None);
        let going_on = next(&mut orders, OPEN, Some(0));
        orders.pass(Some(36));

        assert_eq!(going_on, Some(16));
        assert_eq!(next(&mut orders, LAST_OF_ALL, Some(5)), None);
        assert_eq!(next(&mut orders, OPEN, Some(5)), Some(5));
    }
}
