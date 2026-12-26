//! A failure that stops nothing: it is logged where it happens.

use std::fmt::Display;

pub(crate) trait OrWarn<T> {
    /// The value, or `None` once the failure is logged after `what`.
    fn or_warn(self, what: impl Display) -> Option<T>;
}

impl<T, E: Display> OrWarn<T> for Result<T, E> {
    fn or_warn(self, what: impl Display) -> Option<T> {
        self.inspect_err(|error| tracing::warn!("{what}: {error:#}"))
            .ok()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_failure_is_no_value_and_an_answer_is_itself() {
        assert_eq!("7".parse::<u8>().or_warn("not a number"), Some(7));
        assert_eq!("x".parse::<u8>().or_warn("not a number"), None);
    }
}
