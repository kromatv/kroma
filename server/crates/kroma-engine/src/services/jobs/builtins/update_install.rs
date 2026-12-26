use super::prelude::*;
use crate::services::updates;

pub(super) const SPEC: Builtin = Builtin {
    key: JobKey("update.install"),
    category: Category::Maintenance,
    schedule: Some("*/10 * * * *"),
    triggers: &[],
    run,
};

pub(super) fn run(ctx: &JobContext) -> Result<()> {
    match updates::install_automatically(&ctx.state)?.and_then(|status| status.operation) {
        Some(op) => ctx.info(prepared(&op)),
        None => ctx.info("no automatic update is ready, or the server is in use"),
    }
    Ok(())
}

pub(super) fn prepared(op: &updates::Operation) -> String {
    format!(
        "automatic update to {} is {}; progress is available in Server updates",
        op.target, op.phase
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_scheduled_installer_does_nothing_without_explicit_opt_in() {
        let state = crate::test_support::test_state();
        run(&JobContext::for_test(state.clone())).unwrap();
        assert!(updates::status(&state).operation.is_none());
    }
}
