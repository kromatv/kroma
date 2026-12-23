use std::collections::{HashMap, HashSet};
use std::sync::Mutex;

const KEPT_PER_CALLER: usize = 32;

#[derive(Default)]
pub(crate) struct Refusals(Mutex<HashMap<String, HashSet<String>>>);

impl Refusals {
    pub(crate) fn is_worth_saying(&self, caller: &str, refusal: &str) -> bool {
        let mut said = self.0.lock().unwrap();
        let said = said.entry(caller.to_string()).or_default();
        said.len() < KEPT_PER_CALLER && said.insert(refusal.to_string())
    }

    pub(crate) fn forget(&self, caller: &str) {
        self.0.lock().unwrap().remove(caller);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_refusal_is_said_once_to_each_caller() {
        let refusals = Refusals::default();

        assert!(refusals.is_worth_saying("one", "no"));
        assert!(!refusals.is_worth_saying("one", "no"));
        assert!(refusals.is_worth_saying("one", "never"));
        assert!(refusals.is_worth_saying("two", "no"));
    }

    #[test]
    fn a_caller_refused_for_ever_new_reasons_stops_being_heard() {
        let refusals = Refusals::default();

        let said = (0..100)
            .filter(|n| refusals.is_worth_saying("one", &n.to_string()))
            .count();

        assert_eq!(said, KEPT_PER_CALLER);
        assert!(refusals.is_worth_saying("two", "no"));
    }

    #[test]
    fn a_caller_forgotten_is_heard_again() {
        let refusals = Refusals::default();
        refusals.is_worth_saying("one", "no");
        refusals.is_worth_saying("two", "no");

        refusals.forget("one");

        assert!(refusals.is_worth_saying("one", "no"));
        assert!(!refusals.is_worth_saying("two", "no"));
    }
}
