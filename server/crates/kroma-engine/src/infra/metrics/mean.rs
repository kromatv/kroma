use super::snapshot::Means;

/// The mean of what was read, each reading counted as long as it covers.
#[derive(Clone, Default)]
pub(super) struct Mean {
    weight: f64,
    totals: [f64; 7],
}

impl Mean {
    pub(super) fn add(&mut self, point: Means, weight: f64) {
        self.weight += weight;
        for (total, value) in self.totals.iter_mut().zip(point.values()) {
            *total += value * weight;
        }
    }

    /// `None` until something was read.
    pub(super) fn get(&self) -> Option<Means> {
        (self.weight > 0.0).then(|| Means::of(self.totals.map(|total| total / self.weight)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_value_is_averaged_on_its_own_and_a_longer_reading_counts_for_more() {
        let mut mean = Mean::default();
        assert!(mean.get().is_none());

        mean.add(Means::level(10.0), 3.0);
        mean.add(Means::level(50.0), 1.0);

        assert_eq!(mean.get().unwrap().values(), Means::level(20.0).values());
    }
}
