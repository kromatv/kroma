use std::time::Duration;

const FIRST: Duration = Duration::from_millis(500);
const DOUBLINGS: u32 = 7;
const REFUSED: Duration = Duration::from_secs(300);

/// How long to wait before dialling again. Each wait is shortened by up to
/// half, at random, so the servers of a relay that restarts do not all come
/// back at once.
#[derive(Debug, Default)]
pub(super) struct Pace {
    failures: u32,
}

impl Pace {
    /// The relay was there and closed the connection.
    pub(super) fn again(&mut self) -> Duration {
        self.failures = 0;
        scattered(FIRST)
    }

    /// The relay was not there.
    pub(super) fn later(&mut self) -> Duration {
        let wait = FIRST * 2u32.pow(self.failures.min(DOUBLINGS));
        self.failures += 1;
        scattered(wait)
    }

    /// The relay said no, and will again until something changes.
    pub(super) fn refused() -> Duration {
        scattered(REFUSED)
    }
}

fn scattered(wait: Duration) -> Duration {
    let mut byte = [0];
    let _ = aws_lc_rs::rand::fill(&mut byte);
    wait - wait * u32::from(byte[0]) / 512
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_wait_doubles_to_about_a_minute_and_starts_over_once_the_relay_was_there() {
        let mut pace = Pace::default();

        let waits: Vec<Duration> = (0..12).map(|_| pace.later()).collect();

        for (tried, wait) in waits.iter().enumerate() {
            let whole = Duration::from_millis(500 << tried.min(7));
            assert!(*wait <= whole && *wait > whole / 2, "{tried}: {wait:?}");
        }
        assert!(pace.again() <= FIRST);
        assert!(pace.later() <= FIRST);
    }

    #[test]
    fn a_refusal_waits_for_minutes() {
        let wait = Pace::refused();

        assert!(wait <= REFUSED && wait > REFUSED / 2);
    }
}
