use crate::model::Treatment;

/// The single source of truth for a (subject, stage) status, shared with the
/// per-element drawer so the two never disagree: a present ledger state always
/// wins; with no ledger row, `artifact_done`/`assume_done` decide done vs pending.
pub fn resolve_status(
    ledger_status: Option<&str>,
    artifact_done: bool,
    assume_done: bool,
) -> &'static str {
    match ledger_status {
        Some("failed") => "failed",
        Some("running") => "running",
        Some("pending") => "pending",
        Some(_) => "done",
        None if artifact_done || assume_done => "done",
        None => "pending",
    }
}

pub(super) fn overall_of(treatments: &[Treatment]) -> &'static str {
    let any = |status: &str| treatments.iter().any(|t| t.status == status);
    if any("failed") {
        "failed"
    } else if any("running") {
        "running"
    } else if any("pending") || any("missing") {
        "pending"
    } else {
        "ok"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolve_status_ledger_wins_then_artifacts() {
        assert_eq!(resolve_status(Some("failed"), true, true), "failed");
        assert_eq!(resolve_status(Some("running"), false, false), "running");
        assert_eq!(resolve_status(Some("pending"), true, false), "pending");
        assert_eq!(resolve_status(Some("done"), false, false), "done");
        assert_eq!(resolve_status(None, true, false), "done");
        assert_eq!(resolve_status(None, false, true), "done");
        assert_eq!(resolve_status(None, false, false), "pending");
    }

    #[test]
    fn overall_of_precedence_failed_running_pending_ok() {
        let mk = |s: &str| Treatment {
            key: "x".into(),
            status: s.into(),
            error: None,
        };
        assert_eq!(overall_of(&[mk("done"), mk("done")]), "ok");
        assert_eq!(overall_of(&[mk("done"), mk("pending")]), "pending");
        assert_eq!(overall_of(&[mk("missing"), mk("done")]), "pending");
        assert_eq!(overall_of(&[mk("pending"), mk("running")]), "running");
        assert_eq!(overall_of(&[mk("running"), mk("failed")]), "failed");
        assert_eq!(overall_of(&[]), "ok");
    }
}
