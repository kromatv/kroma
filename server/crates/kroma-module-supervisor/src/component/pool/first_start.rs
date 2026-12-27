use std::sync::{Condvar, Mutex, PoisonError};
use std::time::Duration;

/// How the first start of a component went, for whoever waits to know.
#[derive(Default)]
pub(crate) struct FirstStart {
    outcome: Mutex<Option<Result<(), String>>>,
    known: Condvar,
}

impl FirstStart {
    pub(super) fn went(&self, outcome: Result<(), String>) {
        self.outcome
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .get_or_insert(outcome);
        self.known.notify_all();
    }

    /// Waits up to `limit`. A start still under way by then counts as one that
    /// went well.
    pub(crate) fn wait(&self, limit: Duration) -> Result<(), String> {
        let outcome = self.outcome.lock().unwrap_or_else(PoisonError::into_inner);
        let (outcome, _) = self
            .known
            .wait_timeout_while(outcome, limit, |outcome| outcome.is_none())
            .unwrap_or_else(PoisonError::into_inner);
        outcome.clone().unwrap_or(Ok(()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const LONG: Duration = Duration::from_secs(60);

    #[test]
    fn whoever_waits_hears_how_the_start_went() {
        let start = FirstStart::default();

        let heard = std::thread::scope(|threads| {
            let waiting = threads.spawn(|| start.wait(LONG));
            start.went(Err("no memory".to_string()));
            waiting.join().unwrap()
        });

        assert_eq!(heard, Err("no memory".to_string()));
    }

    #[test]
    fn only_the_first_start_counts() {
        let start = FirstStart::default();

        start.went(Ok(()));
        start.went(Err("a later one".to_string()));

        assert_eq!(start.wait(LONG), Ok(()));
    }

    #[test]
    fn a_start_still_under_way_at_the_limit_counts_as_one_that_went_well() {
        let start = FirstStart::default();

        assert_eq!(start.wait(Duration::from_millis(1)), Ok(()));
    }
}
