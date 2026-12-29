use std::sync::PoisonError;

use super::{HomeMemo, Shelf, FRESH_FOR_MS};

impl<V> Shelf<V> {
    fn age(&self) {
        let mut held = self.held.lock().unwrap_or_else(PoisonError::into_inner);
        for entry in held.values_mut() {
            entry.stamp.at_ms -= FRESH_FOR_MS;
        }
    }
}

impl HomeMemo {
    /// Serves everything remembered so far once more, while a fresh one builds
    /// behind it. For what no stamp sees, such as the modules being up: a home
    /// built before lacks what an embedder and their own rows add to it.
    pub fn build_all_again_behind(&self) {
        self.sections.age();
        self.hero.age();
        self.bands.age();
        self.for_you.age();
    }
}

#[cfg(test)]
mod tests {
    use super::super::store_tests::{kept_at_zero, recalled, stamp};

    #[test]
    fn an_entry_kept_before_the_modules_were_up_is_served_while_another_builds() {
        let shelf = kept_at_zero();

        let before = recalled(&shelf, &stamp(1));
        shelf.age();
        let after = recalled(&shelf, &stamp(1));

        assert_eq!(before, ("fresh", Some(7)));
        assert_eq!(after, ("stale", Some(7)));
    }
}
