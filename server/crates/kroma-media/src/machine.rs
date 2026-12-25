//! What this machine offers, and what its operator allows of it.

use std::num::NonZeroUsize;

/// The logical cores of this machine, taken as four where it cannot say.
pub fn cores() -> usize {
    std::thread::available_parallelism().map_or(4, NonZeroUsize::get)
}

/// The whole number above zero an operator put in the environment `variable`.
pub fn allowed(variable: &str) -> Option<usize> {
    positive(&std::env::var(variable).ok()?)
}

fn positive(text: &str) -> Option<usize> {
    text.trim().parse().ok().filter(|number| *number > 0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_operator_allows_a_whole_number_above_zero_or_nothing() {
        let read = [" 3\n", "1", "0", "-1", "many", ""].map(positive);

        assert_eq!(read, [Some(3), Some(1), None, None, None, None]);
    }

    #[test]
    fn a_variable_nobody_set_allows_nothing_of_its_own() {
        assert_eq!(allowed("KROMA_NOBODY_SETS_THIS"), None);
    }
}
