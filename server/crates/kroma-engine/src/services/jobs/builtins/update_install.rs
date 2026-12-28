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
    let started = updates::install_automatically(&ctx.state)?.and_then(|status| status.operation);
    let idle = match ctx.state.playback.watched() {
        true => "nothing is installed while somebody watches",
        false => "no automatic update is ready",
    };
    ctx.info(started.map_or_else(|| idle.to_owned(), |op| prepared(&op)));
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
    use crate::services::jobs::test_support::run_log;

    #[test]
    fn the_scheduled_installer_does_nothing_without_explicit_opt_in() {
        let state = crate::test_support::test_state();
        run(&JobContext::for_test(state.clone())).unwrap();
        assert!(updates::status(&state).operation.is_none());
        assert_eq!(run_log(&state), ["info: no automatic update is ready"]);
    }

    #[test]
    fn the_scheduled_installer_says_that_it_waits_for_whoever_watches() {
        let state = crate::test_support::test_state();
        let film = crate::services::playback::Ping::default();
        state.playback.upsert(film, Default::default(), None);

        run(&JobContext::for_test(state.clone())).unwrap();

        assert_eq!(
            run_log(&state),
            ["info: nothing is installed while somebody watches"]
        );
    }
}
