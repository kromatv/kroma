//! The pictures others may still be drawn from, and which those are.

/// Pictures that are kept, and room for more of them.
pub(crate) struct Shelf<T> {
    // Each with its place among those shown.
    held: Vec<(i32, T)>,
    free: Vec<T>,
}

/// A picture that is drawn from others.
pub(crate) trait Drawn<'a>: Sized {
    /// What it is decoded by, and what tells the places of all.
    type Sets;
    type Orders: Default;

    /// Reads what a picture says of itself. `None` where that is not known.
    fn new(sets: &'a Self::Sets, picture: &'a [u8], orders: &mut Self::Orders) -> Option<Self>;

    /// Its place among those shown.
    fn order(&self) -> i32;

    /// The places of those it is drawn from.
    fn wants(&self) -> Vec<i32>;

    /// Says that one after it is drawn from it.
    fn is_wanted(&mut self);
}

/// Reads each of `pictures`, and says of it whether one after it is drawn from it. `None`
/// where any is not known.
pub(crate) fn read<'a, T: Drawn<'a>>(sets: &'a T::Sets, pictures: &[&'a [u8]]) -> Option<Vec<T>> {
    let mut orders = T::Orders::default();
    let read = pictures.iter();
    let read = read.map(|picture| T::new(sets, picture, &mut orders));
    let mut pictures: Vec<T> = read.collect::<Option<_>>()?;
    for at in 0..pictures.len() {
        for wanted in pictures[at].wants() {
            let mut before = pictures[..at].iter_mut().rev();
            if let Some(picture) = before.find(|picture| picture.order() == wanted) {
                picture.is_wanted();
            }
        }
    }
    Some(pictures)
}

impl<T> Default for Shelf<T> {
    fn default() -> Self {
        Self {
            held: Vec::new(),
            free: Vec::new(),
        }
    }
}

impl<T> Shelf<T> {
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

    /// Room for a picture, that of one that was let go where there is any.
    pub(crate) fn take(&mut self, new: impl FnOnce() -> T) -> T {
        self.free.pop().unwrap_or_else(new)
    }

    pub(crate) fn hold(&mut self, order: i32, kept: T) {
        self.held.push((order, kept));
    }

    /// Takes back the room of a picture no other is drawn from.
    pub(crate) fn free(&mut self, kept: T) {
        self.free.push(kept);
    }

    /// The picture whose place is `order`, where it is there.
    pub(crate) fn of(&self, order: i32) -> Option<&T> {
        let mut held = self.held.iter();
        held.find_map(|(held, kept)| (*held == order).then_some(kept))
    }
}
