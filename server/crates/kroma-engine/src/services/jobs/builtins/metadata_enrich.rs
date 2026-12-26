//! `metadata.enrich` re-resolves TMDB metadata (posters, overviews, embeddings)
//! for the whole catalog, to completion within the run so progress is tracked.

use super::prelude::*;

pub(super) const SPEC: Builtin = Builtin {
    key: JobKey("metadata.enrich"),
    category: Category::Library,
    schedule: None,
    triggers: &[],
    run,
};

pub(super) fn run(ctx: &JobContext) -> Result<()> {
    let state = &ctx.state;
    if state.config.tmdb_api_key.is_none() {
        ctx.warn("no TMDB API key configured nothing to enrich");
        return Ok(());
    }
    let items = crate::db::list_items(&state.db, None)?;
    let shows = crate::db::list_shows(&state.db, None)?;
    ctx.info("re-enriching every title from TMDB…");

    let summary = crate::services::enrich::run_tracked(
        state,
        &items,
        &shows,
        |done, total| ctx.progress(done, total),
        || ctx.cancelled(),
    );

    let counts = format!(
        "enriched {} of {} titles, {} without a TMDB match, {} failed",
        summary.resolved, summary.total, summary.missed, summary.failed
    );
    if summary.cancelled {
        ctx.warn(format!("cancelled: {counts}"));
        return Ok(());
    }
    ctx.info(counts);

    // Freshly-resolved cast / overview / localized titles only become searchable
    // after a reindex.
    ctx.info("rebuilding search index…");
    let rebuilt = state.search.reindex_from_db(&state.db);
    let rebuilt = rebuilt.inspect_err(|e| ctx.error(format!("search reindex failed: {e:#}")));
    let _ = rebuilt.map(|()| ctx.info("search index rebuilt"));
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::run;
    use crate::services::jobs::test_support::run_log;
    use crate::services::jobs::JobContext;
    use crate::test_support::{seed_movie, test_state, test_state_with_tmdb, FakeTmdb};

    fn empty_page() -> serde_json::Value {
        serde_json::json!({ "page": 1, "total_pages": 1, "results": [] })
    }

    fn log_of(ctx: JobContext) -> Vec<String> {
        let state = ctx.state.clone();
        run(&ctx).unwrap();
        drop(ctx);
        run_log(&state)
    }

    #[test]
    fn without_a_tmdb_key_the_job_says_so_and_does_nothing_else() {
        let state = test_state();
        seed_movie(&state, "itm-1");

        let lines = log_of(JobContext::for_test(state.clone()));
        assert_eq!(lines.len(), 1, "{lines:?}");
        assert!(lines[0].starts_with("warn: "), "{lines:?}");
        assert!(lines[0].contains("TMDB"), "{lines:?}");
        assert!(!lines.iter().any(|l| l.contains("index")), "{lines:?}");
    }

    #[test]
    fn a_finished_pass_reports_its_counts_and_rebuilds_the_index() {
        let state = test_state_with_tmdb("test-key");
        seed_movie(&state, "itm-1");
        let _tmdb = FakeTmdb::start_shared(|_| (200, empty_page()));

        let lines = log_of(JobContext::for_test(state.clone()));
        let joined = lines.join("\n");
        assert!(joined.contains("re-enriching"), "{joined}");
        assert!(
            joined.contains("without a TMDB match"),
            "the counts were not reported: {joined}"
        );
        assert!(joined.contains("search index rebuilt"), "{joined}");
    }

    #[test]
    fn a_cancelled_pass_stops_before_the_reindex() {
        let state = test_state_with_tmdb("test-key");
        seed_movie(&state, "itm-1");
        let _tmdb = FakeTmdb::start_shared(|_| (200, empty_page()));

        let lines = log_of(JobContext::cancelled_for_test(state.clone()));
        let joined = lines.join("\n");
        assert!(
            joined.contains("warn: cancelled: enriched 0 of 1 titles"),
            "{joined}"
        );
        assert!(
            !joined.contains("rebuilding search index"),
            "reindexed anyway: {joined}"
        );
    }

    #[test]
    fn an_empty_catalogue_still_reports_and_reindexes() {
        let state = test_state_with_tmdb("test-key");
        let _tmdb = FakeTmdb::start_shared(|_| (200, empty_page()));
        let joined = log_of(JobContext::for_test(state.clone())).join("\n");
        assert!(joined.contains("enriched 0 of 0 titles"), "{joined}");
        assert!(joined.contains("search index rebuilt"), "{joined}");
    }
}
