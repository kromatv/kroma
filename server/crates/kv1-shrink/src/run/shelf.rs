use crate::picture::Kept;
use crate::sets::OfFilm;

/// The pictures others may still be drawn from.
#[derive(Default)]
pub(crate) struct Shelf {
    // Each with its place among those shown.
    held: Vec<(i32, Kept)>,
    free: Vec<Kept>,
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
        self.free.pop().unwrap_or_else(|| Kept::new(film))
    }

    pub(crate) fn hold(&mut self, order: i32, kept: Kept) {
        self.held.push((order, kept));
    }

    /// Takes back the room of a picture no other is drawn from.
    pub(crate) fn free(&mut self, kept: Kept) {
        self.free.push(kept);
    }

    /// The picture whose place is `order`, where it is there.
    pub(crate) fn of(&self, order: i32) -> Option<&Kept> {
        let mut held = self.held.iter();
        held.find_map(|(held, kept)| (*held == order).then_some(kept))
    }
}
