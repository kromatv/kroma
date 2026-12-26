use std::collections::VecDeque;

/// The newest `KEPT` values pushed, oldest first, and how many of them a store
/// has not taken yet.
pub(crate) struct Ring<T, const KEPT: usize> {
    kept: VecDeque<T>,
    unsaved: usize,
}

impl<T, const KEPT: usize> Default for Ring<T, KEPT> {
    fn default() -> Self {
        Ring {
            kept: VecDeque::new(),
            unsaved: 0,
        }
    }
}

impl<T: Clone, const KEPT: usize> Ring<T, KEPT> {
    pub fn push(&mut self, value: T) {
        if self.kept.len() == KEPT {
            self.kept.pop_front();
        }
        self.kept.push_back(value);
        self.unsaved = KEPT.min(self.unsaved + 1);
    }

    pub fn iter(&self) -> impl Iterator<Item = &T> {
        self.kept.iter()
    }

    pub fn take_unsaved(&mut self) -> Vec<T> {
        let from = self.kept.len() - std::mem::take(&mut self.unsaved);
        self.kept.range(from..).cloned().collect()
    }
}

#[cfg(test)]
mod tests {
    use super::Ring;

    #[test]
    fn a_store_takes_each_value_once() {
        let mut ring = Ring::<u32, 3>::default();
        ring.push(1);
        ring.take_unsaved();
        ring.push(2);

        assert_eq!(ring.take_unsaved(), [2]);
        assert!(ring.take_unsaved().is_empty());
    }

    #[test]
    fn the_oldest_leaves_a_full_ring_even_when_no_store_took_it() {
        let mut ring = Ring::<u32, 3>::default();

        (0..5).for_each(|value| ring.push(value));

        assert_eq!(ring.iter().copied().collect::<Vec<_>>(), [2, 3, 4]);
        assert_eq!(ring.take_unsaved(), [2, 3, 4]);
    }
}
