use crate::picture::Kept;
use crate::sets::OfFilm;

/// The pictures others may still be drawn from.
#[derive(Default)]
pub(crate) struct Shelf {
    // Each with its place among those shown.
    held: Vec<(i32, Kept)>,
    free: Vec<Kept>,
    // One that did not drift, for those that are not there.
    none: Option<Kept>,
}

impl Shelf {
    /// Forgets the pictures of another run.
    pub(crate) fn begin(&mut self) {
        self.keep_only(&[]);
    }

    /// Forgets every picture but those whose places are among `orders`.
    pub(crate) fn keep_only(&mut self, orders: &[i32]) {
        let (held, free) = std::mem::take(&mut self.held)
            .into_iter()
            .partition(|(order, _)| orders.contains(order));
        self.held = held;
        self.free.extend(Vec::into_iter(free).map(|(_, kept)| kept));
    }

    /// Room for a picture of `film`.
    pub(crate) fn take(&mut self, film: &OfFilm) -> Kept {
        self.none.get_or_insert_with(|| Kept::new(film));
        self.free.pop().unwrap_or_else(|| Kept::new(film))
    }

    pub(crate) fn hold(&mut self, order: i32, kept: Kept) {
        self.held.push((order, kept));
    }

    /// The picture whose place is `order`, or one that did not drift.
    pub(crate) fn of(&self, order: i32) -> Option<&Kept> {
        let held = self.held.iter().find(|(held, _)| *held == order);
        held.map(|(_, kept)| kept).or(self.none.as_ref())
    }
}
