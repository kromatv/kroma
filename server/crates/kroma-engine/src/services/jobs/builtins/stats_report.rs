//! `stats.report` sends this install's anonymous heartbeat, unless it was told
//! not to.
//!
//! The scheduling shell only: what is in the payload, and what is kept out of
//! it, lives in `services::stats`. The run log prints the exact bytes that left
//! the box, so an operator can check the claim rather than take it.

use super::prelude::*;

use crate::services::stats;

pub(super) const SPEC: Builtin = Builtin {
    key: JobKey("stats.report"),
    category: Category::Maintenance,
    // The handler decides whether this is the install's own hour: one daily minute for every
    // server would be a spike at the collector.
    schedule: Some("11 * * * *"),
    triggers: &[],
    run,
};

pub(super) fn run(ctx: &JobContext) -> Result<()> {
    if let Some(line) = stats::run(&ctx.state)?.line() {
        ctx.info(line);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::test_state;

    #[test]
    fn a_run_on_an_install_that_switched_it_off_succeeds_and_sends_nothing() {
        let state = test_state();
        state.settings.set_patch(
            &state.db,
            [(stats::ENABLED_KEY.to_string(), serde_json::json!(false))].into(),
        );
        let ctx = JobContext::for_test(state.clone());

        run(&ctx).unwrap();

        assert_eq!(state.settings.get_str(stats::SENT_KEY), "");
    }
}
