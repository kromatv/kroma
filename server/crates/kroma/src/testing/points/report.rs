use std::collections::BTreeSet;

/// What a conformance run found: failures break the contract, warnings are
/// contract fields the provider leaves out or asks it reads less leniently
/// than it could.
#[derive(Debug)]
pub struct Report {
    point: &'static str,
    failures: BTreeSet<String>,
    warnings: BTreeSet<String>,
}

impl Report {
    pub(super) fn new(point: &'static str) -> Self {
        Self {
            point,
            failures: BTreeSet::new(),
            warnings: BTreeSet::new(),
        }
    }

    pub(super) fn fail(&mut self, method: &str, what: String) {
        self.failures.insert(format!("{method}: {what}"));
    }

    pub(super) fn warn(&mut self, method: &str, what: String) {
        self.warnings.insert(format!("{method}: {what}"));
    }

    pub fn failures(&self) -> Vec<&str> {
        self.failures.iter().map(String::as_str).collect()
    }

    pub fn warnings(&self) -> Vec<&str> {
        self.warnings.iter().map(String::as_str).collect()
    }

    /// Panics with every failure, after printing the warnings.
    #[track_caller]
    pub fn assert(self) {
        for warning in &self.warnings {
            eprintln!("{}: {warning}", self.point);
        }
        assert!(
            self.failures.is_empty(),
            "{} does not conform:\n  {}",
            self.point,
            self.failures().join("\n  ")
        );
    }
}
