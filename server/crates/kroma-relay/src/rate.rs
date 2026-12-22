use std::time::Duration;

use tokio::time::Instant;

const LEAST_AHEAD: f64 = 256.0 * 1024.0;

/// How fast bytes may go: so many a second, with a second's worth ahead for
/// the start of a film. A turn may overdraw it, and the next one waits.
#[derive(Debug)]
pub(crate) struct Rate {
    per_second: f64,
    credit: f64,
    at: Instant,
}

impl Rate {
    pub(crate) fn of_bits(per_second: u64) -> Self {
        let per_second = (per_second as f64 / 8.0).max(1.0);
        Self {
            per_second,
            credit: most(per_second),
            at: Instant::now(),
        }
    }

    /// Keeps the debt of the rate this one takes the place of.
    pub(crate) fn after(mut self, last: Option<Self>) -> Self {
        if let Some(mut last) = last {
            last.refill();
            self.credit = last.credit.min(self.credit);
        }
        self
    }

    /// How long until more bytes may go.
    pub(crate) fn wait(&mut self) -> Option<Duration> {
        self.refill();
        (self.credit <= 0.0).then(|| Duration::from_secs_f64((1.0 - self.credit) / self.per_second))
    }

    pub(crate) fn spend(&mut self, bytes: usize) {
        self.credit -= bytes as f64;
    }

    fn refill(&mut self) {
        let now = Instant::now();
        let earned = now.duration_since(self.at).as_secs_f64() * self.per_second;
        self.credit = (self.credit + earned).min(most(self.per_second));
        self.at = now;
    }
}

fn most(per_second: f64) -> f64 {
    per_second.max(LEAST_AHEAD)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::time::advance;

    const MEGABIT: u64 = 1_000_000;

    async fn moved_in(rate: &mut Rate, seconds: u64) -> u64 {
        let end = Instant::now() + Duration::from_secs(seconds);
        let mut moved = 0;
        while Instant::now() < end {
            match rate.wait() {
                Some(wait) => advance(wait).await,
                None => {
                    rate.spend(64 * 1024);
                    moved += 64 * 1024;
                }
            }
        }
        moved
    }

    #[tokio::test(start_paused = true)]
    async fn a_minute_carries_a_minute_of_the_rate_and_one_second_ahead() {
        let mut rate = Rate::of_bits(80 * MEGABIT);

        let moved = moved_in(&mut rate, 60).await;

        let allowed = 61 * 10_000_000;
        assert!(moved.abs_diff(allowed) < 200_000, "{moved} for {allowed}");
    }

    #[tokio::test(start_paused = true)]
    async fn a_quiet_hour_saves_up_no_more_than_a_second() {
        let mut rate = Rate::of_bits(80 * MEGABIT);
        advance(Duration::from_secs(3600)).await;

        let moved = moved_in(&mut rate, 10).await;

        assert!(moved.abs_diff(110_000_000) < 200_000, "{moved}");
    }

    #[tokio::test(start_paused = true)]
    async fn the_last_byte_of_the_credit_makes_the_next_one_wait() {
        let mut rate = Rate::of_bits(80 * MEGABIT);

        rate.spend(9_999_999);
        assert_eq!(rate.wait(), None);

        rate.spend(1);
        assert!(rate.wait().is_some());
    }

    #[tokio::test(start_paused = true)]
    async fn a_new_rate_keeps_the_debt_of_the_last() {
        let mut fast = Rate::of_bits(80 * MEGABIT);
        fast.spend(11_000_000);

        let mut slow = Rate::of_bits(8 * MEGABIT).after(Some(fast));

        assert_eq!(slow.wait().unwrap().as_millis(), 1000);
    }
}
