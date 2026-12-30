//! Which pictures each one may be drawn from, by what those before it say.

use super::sets::{Head, OfFilm, Order};
use crate::sets::Kind;

/// The places among those shown of the pictures of both lists. `None` stands for one that
/// is not there.
pub(crate) type Lists = [Vec<Option<i32>>; 2];

/// The pictures that are kept for those after them.
#[derive(Default)]
pub(crate) struct Orders {
    held: Vec<Held>,
    /// The place of the last picture that was kept, and its number.
    last: i32,
    number: i32,
    /// The number of the last picture of all, and how many were counted before numbers
    /// began again.
    before: i32,
    counted: i32,
    is_begun: bool,
}

/// A picture that is kept.
#[derive(Clone, Copy, Debug)]
struct Held {
    number: i32,
    order: i32,
}

impl Orders {
    /// The place of the next picture among those shown. `None` where one before it is
    /// missing.
    pub(crate) fn next(&mut self, head: &Head, film: &OfFilm) -> Option<i32> {
        let numbers = 1 << film.number_width;
        if head.is_anew {
            *self = Self {
                is_begun: true,
                ..Self::default()
            };
        } else {
            let after = (self.number + 1) % numbers;
            let goes_on = [self.number, after].contains(&head.number);
            (self.is_begun && goes_on).then_some(())?;
        }
        if self.before > head.number {
            self.counted += numbers;
        }
        self.before = head.number;
        let order = match film.order {
            Order::Told { width } => self.place(head.order, 1 << width),
            Order::AsDecoded => 2 * (self.counted + head.number) - i32::from(!head.is_kept),
        };
        Some(order + head.sooner)
    }

    // The place whose lowest bits, of so many values, are `low`.
    fn place(&self, low: i32, values: i32) -> i32 {
        let ahead = (low - self.last).rem_euclid(values);
        self.last + ahead - if ahead > values / 2 { values } else { 0 }
    }

    /// The pictures of both lists of a slice of the picture at `order`.
    pub(crate) fn lists(&self, (head, film): (&Head, &OfFilm), order: i32) -> Lists {
        let numbers = 1 << film.number_width;
        let first = match head.kind {
            Kind::Alone => return Lists::default(),
            Kind::One => [self.by_number(head.number, numbers), Vec::new()],
            Kind::Both => self.by_place(order),
        };
        let mut nth = 0;
        first.map(|held| {
            let list = self.listed(held, (head, nth), numbers);
            nth += 1;
            list
        })
    }

    // The last one that came is the first.
    fn by_number(&self, number: i32, numbers: i32) -> Vec<Held> {
        let mut held = self.held.clone();
        held.sort_by_key(|held| -since(held.number, number, numbers));
        held
    }

    // Those shown before it from the nearest on and then those after, and the other way
    // round.
    fn by_place(&self, order: i32) -> [Vec<Held>; 2] {
        let held = self.held.iter().copied();
        let (mut before, mut after): (Vec<Held>, Vec<Held>) =
            held.partition(|held| held.order < order);
        before.sort_by_key(|held| -held.order);
        after.sort_by_key(|held| held.order);
        let first = [&before[..], &after].concat();
        let mut second = [&after[..], &before].concat();
        let is_same = before.is_empty() || after.is_empty();
        if is_same && second.len() > 1 {
            second.swap(0, 1);
        }
        [first, second]
    }

    // `first` with those the slice wants sooner put in front.
    fn listed(
        &self,
        first: Vec<Held>,
        (head, nth): (&Head, usize),
        numbers: i32,
    ) -> Vec<Option<i32>> {
        let mut list: Vec<Option<Held>> = first.into_iter().map(Some).collect();
        list.resize(head.counts[nth], None);
        let mut number = head.number;
        for (at, by) in head.moved[nth].iter().enumerate() {
            number = (number + by).rem_euclid(numbers);
            let held = self.held.iter().find(|held| held.number == number);
            let is_other = |other: &Option<Held>| other.is_none_or(|other| other.number != number);
            let after = list.split_off(at.min(list.len()));
            list.push(held.copied());
            list.extend(after.into_iter().filter(is_other));
            list.truncate(head.counts[nth]);
        }
        let list = list.into_iter();
        list.map(|held| held.map(|held| held.order)).collect()
    }

    /// The places of the pictures that are kept.
    pub(crate) fn held(&self) -> Vec<i32> {
        self.held.iter().map(|held| held.order).collect()
    }

    /// Goes on after the picture at `order`, which says which ones are kept. `None` where
    /// it forgets one that is not there.
    pub(crate) fn pass(&mut self, (head, film): (&Head, &OfFilm), order: i32) -> Option<()> {
        if !head.is_kept {
            return Some(());
        }
        let numbers = 1 << film.number_width;
        match &head.forgets {
            Some(forgets) => {
                for by in forgets {
                    let number = (head.number - by).rem_euclid(numbers);
                    let at = self.held.iter().position(|held| held.number == number)?;
                    self.held.remove(at);
                }
            }
            None if self.held.len() >= film.holds.max(1) => {
                self.held.remove(0);
            }
            None => {}
        }
        self.held.push(Held {
            number: head.number,
            order,
        });
        self.last = order - head.sooner;
        self.number = head.number;
        Some(())
    }
}

// How far a number is after that of the picture being drawn, which none that is kept is.
fn since(number: i32, of: i32, numbers: i32) -> i32 {
    if number > of {
        number - numbers
    } else {
        number
    }
}

#[cfg(test)]
mod tests;
