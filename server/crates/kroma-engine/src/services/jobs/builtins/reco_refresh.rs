//! `recommendations.refresh` refresh the in-memory embedding snapshot that
//! powers "For You" / similar / themed rows, so the home sections reflect the
//! latest catalog + art, then learns anew how to rank titles and how to order
//! the rows from what every viewer chose. The home follows what it learnt only
//! while that would have done better on those choices than what is written by
//! hand.

use std::sync::Arc;

use kroma_primitives::now_secs;

use super::prelude::*;
use crate::services::reco::Lessons;
use crate::services::reco::evaluate::Past;

// Nightly: rebuild the recommendation indexes from the current library.
pub(super) const SPEC: Builtin = Builtin {
    key: JobKey("recommendations.refresh"),
    category: Category::Recommendations,
    schedule: Some("0 5 * * *"),
    triggers: &[],
    run,
};

pub(super) fn run(ctx: &JobContext) -> Result<()> {
    ctx.info("refreshing recommendation vectors from the database…");
    ctx.state.vectors.refresh_if_stale(&ctx.state.db)?;
    ctx.info("recommendation vectors are up to date");
    learn(ctx)
}

fn learn(ctx: &JobContext) -> Result<()> {
    let state = &ctx.state;
    let past = Past::read(state)?;
    let (replay, targets) = (past.replay(&state.vectors), past.targets(0));
    let titles = replay.learnt(&targets, || !ctx.cancelled());
    let rows = replay.ordered(state, &targets, || !ctx.cancelled());
    if ctx.cancelled() {
        return Ok(());
    }
    let lessons = Lessons {
        titles: followed(ctx, "weights", titles.winner()),
        rows: followed(ctx, "order of rows", rows.winner()),
    };
    state.home.learnt.keep(&state.db, (lessons, now_secs()))
}

fn followed<T>(ctx: &JobContext, what: &str, winner: Option<(String, T)>) -> Option<Arc<T>> {
    ctx.info(match &winner {
        Some((name, _)) => format!("the home follows the {what} {name}"),
        None => {
            format!("no {what} it learnt does better than the home's own yet: it keeps its own")
        }
    });
    winner.map(|(_, learnt)| Arc::new(learnt))
}

#[cfg(test)]
mod tests {
    use super::run;
    use crate::services::jobs::JobContext;
    use crate::services::jobs::test_support::run_log;
    use crate::state::SharedState;
    use crate::test_support::{seed_movie, test_state};

    #[test]
    fn a_vector_stored_since_the_last_refresh_reaches_the_in_memory_snapshot() {
        let state = test_state();
        seed_movie(&state, "itm-1");
        crate::db::set_item_vector(&state.db, "itm-1", &[1.0f32, 0.0]).unwrap();
        assert!(state.vectors.vectors_for(&["itm-1".to_string()]).is_empty());

        run(&JobContext::for_test(state.clone())).unwrap();

        assert_eq!(state.vectors.vectors_for(&["itm-1".to_string()]).len(), 1);
    }

    fn taking_the_worst_rated(titles: usize) -> SharedState {
        let state = test_state();
        let user = kroma_db::create_user(&state.db, "ana@t.dev", "Ana", "h", &[]).unwrap();
        for n in 0..titles + 40 {
            let (id, rating) = (format!("itm-{n:03}"), if n < titles { 3 } else { 9 });
            seed_movie(&state, &id);
            state.sql(&format!(
                "UPDATE items SET added_at = '2020-01-01T00:00:00Z', metadata = json('{{\"tmdbId\":{n},\"tmdbUrl\":\"x\",\"rating\":{rating}}}') WHERE id = '{id}'"
            ));
            if n < titles {
                kroma_db::upsert_progress(&state.db, &user.id, &id, 7_100_000, Some(7_200_000))
                    .unwrap();
                state.sql(&format!(
                    "UPDATE progress SET updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-{} hours') WHERE item_id = '{id}'",
                    titles - n
                ));
            }
        }
        state
    }

    #[test]
    fn the_home_ranks_by_what_the_night_learnt_once_it_ranks_better() {
        let (few, enough) = (taking_the_worst_rated(8), taking_the_worst_rated(44));

        for state in [&few, &enough] {
            run(&JobContext::for_test(state.clone())).unwrap();
        }

        let said = |state, line: &str| run_log(state).iter().any(|told| told.contains(line));
        assert!(said(&few, "no weights it learnt does better"));
        assert!(said(&few, "no order of rows it learnt does better"));
        assert!(few.home.learnt.get(&few.db).titles.is_none());
        assert!(said(&enough, "the home follows the weights learnt for"));
        assert!(enough.home.learnt.get(&enough.db).titles.is_some());
    }

    #[test]
    fn a_night_cut_short_leaves_the_home_as_it_was() {
        let state = taking_the_worst_rated(44);
        run(&JobContext::for_test(state.clone())).unwrap();
        let before = state.home.learnt.get(&state.db);

        run(&JobContext::cancelled_for_test(state.clone())).unwrap();

        assert_eq!(state.home.learnt.get(&state.db), before);
        assert!(before.titles.is_some());
    }
}
