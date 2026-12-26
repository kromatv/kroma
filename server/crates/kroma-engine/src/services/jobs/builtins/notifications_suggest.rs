//! `notifications.suggest` tells each viewer of one title they would like,
//! shortly before the hour they usually watch at. Whether it is their hour and
//! which title it is live in `services::notify::suggest`; this is the clock.

use kroma_primitives::now_secs;

use super::prelude::*;
use crate::services::notify::suggest;

pub(super) const SPEC: Builtin = Builtin {
    key: JobKey("notifications.suggest"),
    category: Category::Recommendations,
    schedule: Some("5 * * * *"),
    triggers: &[],
    run,
};

pub(super) fn run(ctx: &JobContext) -> Result<()> {
    let told = suggest::run(&ctx.state, now_secs())?;
    ctx.info(match told {
        0 => "nobody to suggest a title to this hour".to_string(),
        told => format!("suggested a title to {told} viewer(s)"),
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::jobs::test_support::run_log;
    use crate::services::notify::suggest::fixtures::House;
    use crate::services::reco::genre::COMEDY;

    #[test]
    fn a_run_says_how_many_viewers_it_told_and_when_there_was_nobody_to_tell() {
        let house = House::at(now_secs(), &[("airplane", COMEDY)]);
        let ctx = JobContext::for_test(house.state.clone());

        run(&ctx).unwrap();
        run(&ctx).unwrap();

        drop(ctx);
        assert_eq!(
            run_log(&house.state),
            [
                "info: suggested a title to 1 viewer(s)",
                "info: nobody to suggest a title to this hour"
            ]
        );
    }
}
