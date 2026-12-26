use super::{ratio, ROW};

/// Where the films looked for beside others were found.
#[derive(Debug, Default)]
pub struct Found {
    pub pairs: usize,
    pub first: usize,
    pub hits: usize,
    reciprocal: f64,
}

impl Found {
    /// One more, with `place` others before it.
    pub fn record(&mut self, place: usize) {
        self.pairs += 1;
        self.first += usize::from(place == 0);
        self.hits += usize::from(place < ROW);
        self.reciprocal += 1.0 / (place + 1) as f64;
    }

    /// The line a job logs for the ranking `name`, `sought` being what was
    /// looked for.
    pub fn line(&self, (name, sought): (&str, &str)) -> String {
        format!(
            "beside a film, {name}: {sought} came first {:.1}% of the time and in the first {ROW} {:.1}%, mean reciprocal rank {:.3}",
            100.0 * ratio(self.first as f64, self.pairs),
            100.0 * ratio(self.hits as f64, self.pairs),
            ratio(self.reciprocal, self.pairs)
        )
    }
}
