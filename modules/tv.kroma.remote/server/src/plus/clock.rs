//! When to ask the licence service again. A server that never had a licence
//! never asks.

use super::licence::LicenceState;

const EVERY: i64 = 6 * 60 * 60;
const EVERY_WHILE_STOPPED: i64 = 15 * 60;
const EVERY_AFTER_A_FAILURE: i64 = 5 * 60;
const EVERY_WHILE_READ: i64 = 60;
const EVERY_WHILE_BUYING: i64 = 15;
const READ_FOR: i64 = 30;
const BUYING_FOR: i64 = 60 * 60;

/// What decides when the next question is due, in unix seconds.
#[derive(Debug, Clone, Copy, Default)]
pub(crate) struct Clock {
    pub(crate) asked: i64,
    pub(crate) failed: bool,
    pub(crate) read: i64,
    pub(crate) buying: Option<i64>,
}

impl Clock {
    pub(crate) fn is_buying(&self, now: i64) -> bool {
        self.buying.is_some_and(|since| now - since < BUYING_FOR)
    }

    pub(crate) fn is_due(&self, held: Option<LicenceState>, now: i64) -> bool {
        self.pause(held, now)
            .is_some_and(|pause| now - self.asked >= pause)
    }

    fn pause(&self, held: Option<LicenceState>, now: i64) -> Option<i64> {
        if self.is_buying(now) {
            return Some(EVERY_WHILE_BUYING);
        }
        let state = held?;
        if now - self.read < READ_FOR {
            return Some(EVERY_WHILE_READ);
        }
        Some(match state {
            _ if self.failed => EVERY_AFTER_A_FAILURE,
            LicenceState::Blocked | LicenceState::Ended => EVERY_WHILE_STOPPED,
            LicenceState::Active | LicenceState::Slowed => EVERY,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: i64 = 1_800_000_000;

    const RUNS: Option<LicenceState> = Some(LicenceState::Active);

    fn first_due(clock: Clock, held: Option<LicenceState>) -> Option<i64> {
        (0..=EVERY).find(|after| clock.is_due(held, NOW + after))
    }

    fn asked() -> Clock {
        Clock {
            asked: NOW,
            ..Clock::default()
        }
    }

    #[test]
    fn a_licence_is_read_again_four_times_a_day() {
        assert_eq!(first_due(asked(), RUNS), Some(EVERY));
        assert_eq!(first_due(asked(), Some(LicenceState::Slowed)), Some(EVERY));
    }

    #[test]
    fn a_licence_that_stopped_is_read_again_every_quarter_of_an_hour() {
        for stopped in [LicenceState::Blocked, LicenceState::Ended] {
            assert_eq!(first_due(asked(), Some(stopped)), Some(15 * 60));
        }
    }

    #[test]
    fn a_server_without_a_licence_never_asks() {
        assert_eq!(first_due(asked(), None), None);
    }

    #[test]
    fn a_failure_is_tried_again_after_five_minutes() {
        let clock = Clock {
            failed: true,
            ..asked()
        };

        assert_eq!(first_due(clock, RUNS), Some(EVERY_AFTER_A_FAILURE));
        assert_eq!(first_due(clock, None), None);
    }

    #[test]
    fn a_page_somebody_reads_is_at_most_a_minute_old() {
        let clock = Clock {
            asked: NOW - EVERY_WHILE_READ,
            read: NOW,
            ..Clock::default()
        };

        assert!(clock.is_due(RUNS, NOW));
        assert!(clock.is_due(RUNS, NOW + READ_FOR - 1));
        assert!(!clock.is_due(RUNS, NOW + READ_FOR));
        assert!(!clock.is_due(None, NOW));
    }

    #[test]
    fn a_purchase_is_looked_for_until_its_page_closes() {
        let clock = Clock {
            buying: Some(NOW),
            ..asked()
        };

        assert_eq!(first_due(clock, None), Some(EVERY_WHILE_BUYING));
        assert!(clock.is_due(None, NOW + BUYING_FOR - 1));
        assert!(!clock.is_due(None, NOW + BUYING_FOR));
    }
}
