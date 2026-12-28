//! `sections.curate`: the job orchestrating editorial curation — deterministic
//! director collections plus LLM-curated rows. The curation logic itself lives
//! in `services::sections::curate`.

use super::prelude::*;

pub(super) const SPEC: Builtin = Builtin {
    key: JobKey("sections.curate"),
    category: Category::Recommendations,
    schedule: Some("0 6 * * *"),
    triggers: &[],
    run,
};

const MAX_CURATE_CATALOG: usize = 600;

// A one-call-per-turn model needs ~2 turns (genres+people) + up to `MAX_LLM`
// (14, in `curate.rs`) `find_titles` + a few `get_title` + the final reply.
const MAX_TOOL_STEPS: usize = 24;

pub(super) fn run(ctx: &JobContext) -> Result<()> {
    use crate::infra::events::ServerEvent;
    use crate::services::sections::curate;
    let state = &ctx.state;

    let items = crate::db::list_items(&state.db, None)?;
    let shows = crate::db::list_shows(&state.db, None)?;
    let catalog = curate::build_catalog(&items, &shows);
    ctx.info(format!("catalog: {} titles", catalog.len()));

    let director_rows = curate::director_collections(&catalog);
    ctx.debug(format!("director collections: {}", director_rows.len()));
    if director_rows.is_empty() {
        ctx.debug("no director collections crew metadata may be missing; re-run metadata.enrich");
    }

    let llm_rows = match llm_collections(ctx, &catalog) {
        Some(rows) => rows,
        None => earlier_llm_rows(ctx)?,
    };

    let mut rows = interleave(director_rows.into_iter(), llm_rows.into_iter());
    for (i, r) in rows.iter_mut().enumerate() {
        r.rank = i as i64;
    }
    let n = rows.len();
    crate::db::set_curated(&state.db, &rows)?;
    ctx.info(format!("curated {n} collections"));
    state.events.publish(ServerEvent::LibraryUpdated);
    Ok(())
}

fn llm_collections(
    ctx: &JobContext,
    catalog: &[crate::services::sections::curate::CatalogEntry],
) -> Option<Vec<crate::db::CuratedRow>> {
    let llm = crate::infra::llm::from_settings(&ctx.state.settings);
    if !llm.available() {
        ctx.warn("no LLM configured only deterministic director collections (enable one under Admin → IA)");
        return Some(Vec::new());
    }
    let max_tokens = crate::services::llm::localized_reply_budget(&ctx.state.settings, 4096);
    match curate_with_tools(ctx, &*llm, catalog, max_tokens) {
        Ok(rows) if !rows.is_empty() => Some(rows),
        Ok(_) => {
            ctx.warn("tool-driven curate returned no usable collections falling back to catalog-in-prompt");
            curate_with_prompt(ctx, &*llm, catalog, max_tokens)
        }
        Err(e) => {
            ctx.error(format!(
                "tool-driven curate failed: {e:#} falling back to catalog-in-prompt"
            ));
            curate_with_prompt(ctx, &*llm, catalog, max_tokens)
        }
    }
}

fn earlier_llm_rows(ctx: &JobContext) -> Result<Vec<crate::db::CuratedRow>> {
    let kept: Vec<_> = crate::db::get_curated(&ctx.state.db)?
        .into_iter()
        .filter(|r| r.source == "llm")
        .collect();
    ctx.warn(format!(
        "no readable answer from the model keeping the {} collections it curated before",
        kept.len()
    ));
    Ok(kept)
}

// Errors on purpose, so the caller can fall back to the catalog-in-prompt path.
fn curate_with_tools(
    ctx: &JobContext,
    llm: &dyn crate::infra::llm::LlmClient,
    catalog: &[crate::services::sections::curate::CatalogEntry],
    max_tokens: u32,
) -> Result<Vec<crate::db::CuratedRow>> {
    use crate::infra::llm::{ToolBox, ToolRun};
    use crate::services::llm::CatalogTools;
    use crate::services::sections::curate;

    let tools = CatalogTools::new(ctx.state.db.clone(), Some(ctx.debug_logger()));
    let defs = tools.defs();
    let (system, user) = curate::tool_curate_prompt();
    ctx.debug(format!(
        "tool-driven curate via {} ({} tools, ≤{} steps)",
        llm.describe(),
        defs.len(),
        MAX_TOOL_STEPS
    ));
    let reply = llm.run_tools(&ToolRun {
        system: &system,
        user: &user,
        tools: &defs,
        toolbox: &tools,
        max_tokens,
        max_steps: MAX_TOOL_STEPS,
    })?;
    rows_by_id(ctx, &reply, catalog)
}

fn rows_by_id(
    ctx: &JobContext,
    reply: &str,
    catalog: &[crate::services::sections::curate::CatalogEntry],
) -> Result<Vec<crate::db::CuratedRow>> {
    use crate::services::sections::curate;

    let specs = curate::parse_curate(reply)?;
    let (rows, dropped) = curate::resolve_members_by_id(&specs, catalog);
    ctx.info(format!(
        "LLM tool collections: {} kept, {} dropped (< {} valid ids)",
        rows.len(),
        dropped,
        curate::MIN_ITEMS
    ));
    Ok(rows)
}

// The fallback: titles go in the prompt and come back as titles, matched to
// ids. Logs and returns None on a request or parse failure.
fn curate_with_prompt(
    ctx: &JobContext,
    llm: &dyn crate::infra::llm::LlmClient,
    catalog: &[crate::services::sections::curate::CatalogEntry],
    max_tokens: u32,
) -> Option<Vec<crate::db::CuratedRow>> {
    use crate::services::sections::curate;

    let pruned = curate::prune_for_prompt(catalog, MAX_CURATE_CATALOG);
    let (system, user) = curate::build_curate_prompt(&pruned);
    ctx.debug(format!(
        "catalog-in-prompt curate: {} titles, {} chars → {}",
        pruned.len(),
        system.len() + user.len(),
        llm.describe()
    ));
    match llm.complete(&system, &user, max_tokens) {
        Ok(reply) => match curate::parse_curate(&reply) {
            Ok(specs) => {
                let (rows, dropped) = curate::resolve_members(&specs, catalog);
                ctx.info(format!(
                    "LLM collections: {} kept, {} dropped (< {} catalog matches)",
                    rows.len(),
                    dropped,
                    curate::MIN_ITEMS
                ));
                Some(rows)
            }
            Err(e) => {
                ctx.error(format!(
                    "could not parse model reply: {e} reply: {}",
                    snippet(&reply)
                ));
                None
            }
        },
        Err(e) => {
            ctx.error(format!("LLM request failed: {e:#}"));
            None
        }
    }
}

fn interleave<T>(mut a: impl Iterator<Item = T>, mut b: impl Iterator<Item = T>) -> Vec<T> {
    let mut out = Vec::new();
    loop {
        match (a.next(), b.next()) {
            (Some(x), Some(y)) => {
                out.push(x);
                out.push(y);
            }
            (Some(x), None) => out.push(x),
            (None, Some(y)) => out.push(y),
            (None, None) => break,
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use std::collections::HashMap;

    use super::{interleave, run};
    use crate::db::CuratedRow;
    use crate::services::jobs::JobContext;
    use crate::test_support::{seed_movie, seed_show_episode, test_state, FakeLlm};

    const FIVE: [&str; 5] = ["itm-1", "itm-2", "itm-3", "itm-4", "itm-5"];

    fn stale_row() -> CuratedRow {
        CuratedRow {
            key: "stale".into(),
            rank: 0,
            source: "llm".into(),
            item_ids: vec!["itm-gone".into()],
            titles: HashMap::from([("en".to_string(), "Yesterday's row".to_string())]),
            reasons: HashMap::new(),
        }
    }

    fn naming(members: &[&str]) -> FakeLlm {
        FakeLlm::always(&format!(
            r#"[{{"title":{{"en":"Slow Burn Thrillers"}},"reason":{{"en":"Because"}},"members":{members:?}}}]"#
        ))
    }

    fn curated_by(llm: &FakeLlm) -> Vec<CuratedRow> {
        let state = test_state();
        for n in 1..=8 {
            seed_movie(&state, &format!("itm-{n}"));
        }
        crate::db::set_curated(&state.db, &[stale_row()]).unwrap();
        llm.configure(&state);

        run(&JobContext::for_test(state.clone())).unwrap();

        crate::db::get_curated(&state.db).unwrap()
    }

    #[test]
    fn runs_on_an_empty_library() {
        let state = test_state();
        run(&JobContext::for_test(state.clone())).unwrap();
        assert!(crate::db::get_curated(&state.db).unwrap().is_empty());
    }

    #[test]
    fn with_no_model_to_ask_whatever_was_curated_before_is_replaced() {
        let state = test_state();
        seed_movie(&state, "itm-1");
        seed_show_episode(&state, "shw-1", "ep-1");
        crate::db::set_curated(&state.db, &[stale_row()]).unwrap();

        run(&JobContext::for_test(state.clone())).unwrap();

        assert!(crate::db::get_curated(&state.db).unwrap().is_empty());
    }

    #[test]
    fn five_films_of_one_director_make_a_row_with_no_model_to_ask() {
        let state = test_state();
        FIVE.iter().for_each(|id| seed_movie(&state, id));
        state.sql(
            r#"UPDATE items SET metadata = '{"tmdbId":1,"tmdbUrl":"x","genres":[],"crew":[{"name":"Agnes Varda","job":"Director"}]}'"#,
        );

        run(&JobContext::for_test(state.clone())).unwrap();

        let rows = crate::db::get_curated(&state.db).unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!((rows[0].source.as_str(), rows[0].item_ids.len()), ("director", 5));
    }

    #[test]
    fn interleave_alternates_and_drains_the_longer_side() {
        assert_eq!(
            interleave([1, 2].into_iter(), [3, 4].into_iter()),
            vec![1, 3, 2, 4]
        );
        assert_eq!(
            interleave([1, 2, 3].into_iter(), [9].into_iter()),
            vec![1, 9, 2, 3]
        );
        assert_eq!(
            interleave([1].into_iter(), [7, 8, 9].into_iter()),
            vec![1, 7, 8, 9]
        );
        assert_eq!(
            interleave(std::iter::empty(), [1, 2].into_iter()),
            vec![1, 2]
        );
        assert_eq!(
            interleave([1, 2].into_iter(), std::iter::empty()),
            vec![1, 2]
        );
        assert!(interleave(std::iter::empty::<i32>(), std::iter::empty()).is_empty());
    }

    #[test]
    fn a_model_that_answers_with_catalog_ids_has_its_collection_published() {
        let rows = curated_by(&naming(&[&FIVE[..], &["not-a-real-id"]].concat()));

        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].rank, 0);
        assert_eq!(rows[0].item_ids, FIVE);
        assert_eq!(rows[0].source, "llm");
        assert_eq!(rows[0].titles["en"], "Slow Burn Thrillers");
    }

    #[test]
    fn a_collection_short_of_the_floor_falls_back_to_the_catalog_prompt() {
        let ours = &FIVE[..crate::services::sections::curate::MIN_ITEMS - 1];

        for members in [&["tt-1", "tt-2", "tt-3", "tt-4", "tt-5"], ours] {
            let llm = naming(members);

            assert!(curated_by(&llm).is_empty());
            assert_eq!(
                llm.requests().len(),
                2,
                "the tool pass and then the prompt pass"
            );
        }
    }

    #[test]
    fn a_model_that_answers_with_titles_has_them_matched_and_an_invented_one_left_out() {
        let titles = ["Title itm-1", "TITLE ITM-2", "title itm-3", "Title itm-4"];

        let held = curated_by(&naming(&[&titles[..], &["Title itm-5"]].concat()));
        let invented = curated_by(&naming(&[&titles[..], &["A Film We Do Not Have"]].concat()));

        assert_eq!(held.len(), 1);
        assert_eq!(held[0].item_ids, FIVE);
        assert!(invented.is_empty());
    }

    #[test]
    fn a_model_with_no_readable_answer_leaves_the_earlier_collections_in_place() {
        let wordy = FakeLlm::always("I'm sorry, I can't help with that.");

        for llm in [wordy, FakeLlm::failing(500)] {
            let rows = curated_by(&llm);

            assert_eq!(rows.len(), 1);
            assert_eq!(rows[0].key, "stale");
            assert_eq!(rows[0].titles["en"], "Yesterday's row");
            assert!(
                llm.requests().len() >= 2,
                "the tool pass and then the prompt pass"
            );
        }
    }
}
