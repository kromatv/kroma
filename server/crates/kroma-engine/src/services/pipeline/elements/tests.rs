use super::*;
use crate::test_support;

fn all_filter() -> Filter {
    Filter {
        status: "all".into(),
        kind: "all".into(),
        query: String::new(),
        page: 0,
        limit: 50,
    }
}

#[test]
fn list_groups_catalog_and_overlays_the_ledger() {
    let state = test_support::test_state();
    test_support::seed_movie(&state, "m1");
    test_support::seed_show_episode(&state, "sh1", "ep1");
    test_support::seed_task(
        &state,
        "metadata",
        "item",
        "m1",
        "failed",
        Some("meta boom"),
    );

    let page = list(&state, &all_filter()).unwrap();

    assert_eq!(page.total, 3);
    assert_eq!(page.counts.total, 3);
    assert_eq!(
        (page.counts.film, page.counts.series, page.counts.episode),
        (1, 1, 1)
    );
    assert_eq!(page.counts.failed, 1);
    assert_eq!(page.counts.pending, 2);
    assert_eq!((page.counts.ok, page.counts.running), (0, 0));

    let movie = page
        .elements
        .iter()
        .find(|e| e.id == "m1")
        .expect("movie row present");
    assert_eq!(movie.kind, "film");
    assert_eq!(movie.overall, "failed");
    let meta = movie
        .treatments
        .iter()
        .find(|t| t.key == "metadata")
        .unwrap();
    assert_eq!(meta.status, "failed");
    assert_eq!(meta.error.as_deref(), Some("meta boom"));

    let show = page
        .elements
        .iter()
        .find(|e| e.id == "sh1")
        .expect("show row present");
    assert_eq!(show.kind, "series");
    assert_eq!(show.ep_stats.as_ref().unwrap().episodes, 1);
}

#[test]
fn list_applies_kind_and_status_filters_with_full_catalog_counts() {
    let state = test_support::test_state();
    test_support::seed_movie(&state, "m1");
    test_support::seed_show_episode(&state, "sh1", "ep1");
    test_support::seed_task(&state, "metadata", "item", "m1", "failed", Some("x"));

    let failed = list(
        &state,
        &Filter {
            status: "failed".into(),
            kind: "all".into(),
            query: String::new(),
            page: 0,
            limit: 50,
        },
    )
    .unwrap();
    assert_eq!(failed.total, 1);
    assert_eq!(failed.elements.len(), 1);
    assert_eq!(failed.elements[0].id, "m1");
    assert_eq!(
        failed.counts.total, 3,
        "counts are over the full catalog, not the filtered page"
    );

    let films = list(
        &state,
        &Filter {
            status: "all".into(),
            kind: "film".into(),
            query: String::new(),
            page: 0,
            limit: 50,
        },
    )
    .unwrap();
    assert_eq!(films.total, 1);
    assert!(films.elements.iter().all(|e| e.kind == "film"));
}

fn statuses(page: &PipelineElements, id: &str) -> Vec<(String, String)> {
    let row = page.elements.iter().find(|row| row.id == id).unwrap();
    row.treatments
        .iter()
        .map(|treatment| (treatment.key.clone(), treatment.status.clone()))
        .collect()
}

fn named(pairs: &[(&str, &str)]) -> Vec<(String, String)> {
    pairs
        .iter()
        .map(|(key, status)| (key.to_string(), status.to_string()))
        .collect()
}

#[test]
fn a_film_reads_each_stage_from_its_own_ledger() {
    let state = test_support::test_state();
    test_support::seed_movie(&state, "m1");
    test_support::seed_task(&state, "storyboard", "item", "m1", "running", None);
    test_support::seed_task(
        &state,
        "subtitles",
        "item",
        "m1",
        "failed",
        Some("no audio"),
    );
    test_support::seed_task(&state, "credits", "item", "m1", "pending", None);
    test_support::seed_task(&state, "embed", "item", "m1", "done", None);
    test_support::seed_task(&state, "preview", "item", "m1", "running", None);
    test_support::seed_task(&state, "songs", "item", "m1", "failed", Some("no sound"));

    let page = list(&state, &all_filter()).unwrap();

    assert_eq!(
        statuses(&page, "m1"),
        named(&[
            ("probe", "pending"),
            ("metadata", "pending"),
            ("storyboard", "running"),
            ("subtitles", "failed"),
            ("credits", "pending"),
            ("embed", "done"),
            ("preview", "running"),
            ("songs", "failed"),
        ])
    );
}

#[test]
fn an_episode_takes_its_markers_from_the_ledger_of_its_season() {
    let state = test_support::test_state();
    test_support::seed_show_episode(&state, "sh1", "ep1");
    test_support::seed_task(&state, "markers", "season", "sh1#1", "failed", Some("x"));

    let page = list(&state, &all_filter()).unwrap();

    assert_eq!(
        statuses(&page, "ep1"),
        named(&[
            ("probe", "pending"),
            ("storyboard", "done"),
            ("subtitles", "done"),
            ("markers", "failed"),
        ])
    );
}

#[test]
fn an_episode_with_no_season_waits_for_no_markers() {
    let state = test_support::test_state();
    test_support::seed_show_episode(&state, "sh1", "ep1");
    test_support::seed_task(&state, "markers", "season", "sh1#1", "failed", Some("x"));
    state.sql("UPDATE items SET season = NULL WHERE id = 'ep1'");

    let page = list(&state, &all_filter()).unwrap();

    assert!(statuses(&page, "ep1").contains(&("markers".into(), "done".into())));
}

#[test]
fn a_show_counts_the_episodes_and_seasons_each_stage_is_done_with() {
    let state = test_support::test_state();
    test_support::seed_show_episode(&state, "sh1", "ep1");
    test_support::seed_task(&state, "storyboard", "item", "ep1", "done", None);
    test_support::seed_task(&state, "markers", "season", "sh1#1", "done", None);

    let page = list(&state, &all_filter()).unwrap();

    let show = page.elements.iter().find(|row| row.id == "sh1").unwrap();
    let stats = show.ep_stats.as_ref().unwrap();
    assert_eq!(
        (stats.episodes, stats.storyboarded, stats.probed),
        (1, 1, 0)
    );
    assert_eq!((stats.seasons, stats.marker_seasons), (1, 1));
    assert_eq!(show.season_count, Some(1));
    assert_eq!(
        statuses(&page, "sh1"),
        named(&[("metadata", "pending"), ("embed", "pending")])
    );
}

#[test]
fn a_page_past_the_end_is_the_last_one() {
    let state = test_support::test_state();
    for id in ["m1", "m2", "m3"] {
        test_support::seed_movie(&state, id);
    }

    let page = list(
        &state,
        &Filter {
            page: 9,
            limit: 2,
            ..all_filter()
        },
    )
    .unwrap();

    assert_eq!((page.total, page.pages, page.page), (3, 2, 1));
    assert_eq!(page.elements.len(), 1);
}

#[test]
fn a_page_size_is_held_between_one_and_a_hundred() {
    let state = test_support::test_state();
    for number in 0..101 {
        test_support::seed_movie(&state, &format!("m{number}"));
    }
    let sized = |limit: i64| {
        let filter = Filter {
            limit,
            ..all_filter()
        };
        list(&state, &filter).unwrap()
    };

    let (none, many) = (sized(0), sized(1000));

    assert_eq!((none.elements.len(), none.pages), (1, 101));
    assert_eq!((many.elements.len(), many.pages), (100, 2));
}

#[test]
fn a_catalog_with_no_match_is_one_empty_page() {
    let state = test_support::test_state();
    test_support::seed_movie(&state, "m1");

    let page = list(
        &state,
        &Filter {
            query: "nowhere".into(),
            page: -3,
            ..all_filter()
        },
    )
    .unwrap();

    assert_eq!((page.total, page.pages, page.page), (0, 1, 0));
    assert_eq!(page.counts.total, 1);
}

#[test]
fn a_query_is_matched_whatever_its_case_and_the_spaces_around_it() {
    let state = test_support::test_state();
    test_support::seed_movie(&state, "m1");
    test_support::seed_movie(&state, "m2");

    let page = list(
        &state,
        &Filter {
            query: "  TITLE M1 ".into(),
            ..all_filter()
        },
    )
    .unwrap();

    assert_eq!(page.total, 1);
    assert_eq!(page.elements[0].id, "m1");
}
