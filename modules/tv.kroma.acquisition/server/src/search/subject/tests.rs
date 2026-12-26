use kroma::db::testing::temp_pool;
use kroma::domain::RequestStatus;
use kroma::host::testing::StubHost;
use kroma_module_sdk::requests::testing::FakeTmdb;
use serde_json::json;

use super::*;
use crate::search::best::test_world::{monitor, monitored, want, wanted_row};

#[test]
fn a_request_and_a_title_never_share_a_cache_slot() {
    let request = Subject::request("603");
    let title = Subject::Title {
        kind: RequestKind::Movie,
        tmdb_id: 603,
    };

    assert_ne!(
        request.cache_key(SearchScope::All),
        title.cache_key(SearchScope::All)
    );
}

#[test]
fn a_subject_reads_from_its_json() {
    let title: Subject =
        serde_json::from_value(json!({ "type": "title", "kind": "show", "tmdbId": 77 })).unwrap();
    let request: Subject =
        serde_json::from_value(json!({ "type": "request", "requestId": "r1" })).unwrap();

    assert_eq!(
        title,
        Subject::Title {
            kind: RequestKind::Show,
            tmdb_id: 77
        }
    );
    assert_eq!(request, Subject::request("r1"));
}

fn host() -> StubHost {
    StubHost::with_core(temp_pool("acq-subject"))
}

fn approve(host: &StubHost, id: &str, kind: RequestKind, tmdb_id: u64) {
    let request = db::NewRequest {
        id: id.into(),
        kind,
        tmdb_id,
        title: "Show".into(),
        year: Some(2020),
        status: RequestStatus::Approved,
        ..db::NewRequest::default()
    };
    db::insert_request(host.db(), &request, 1).unwrap();
}

fn show_ledger(host: &StubHost, request_id: Option<&str>) {
    let show = monitored(RequestKind::Show, 1, "Show", Some(2020));
    monitor(host, &show);
    let mut rows = vec![
        wanted_row("a", &show, Some(1), Some(1), "wanted"),
        wanted_row("b", &show, Some(1), Some(2), "available"),
    ];
    for row in &mut rows {
        row.request_id = request_id.map(str::to_string);
    }
    want(host, &rows);
}

fn title(kind: RequestKind, tmdb_id: u64) -> Subject {
    Subject::Title { kind, tmdb_id }
}

#[test]
fn a_titles_search_covers_every_row_whatever_its_state() {
    let host = host();
    show_ledger(&host, None);

    let resolved = resolve(&host, &title(RequestKind::Show, 1), SearchScope::All).unwrap();

    assert_eq!(resolved.title, "Show");
    assert_eq!(resolved.year, Some(2020));
    assert_eq!(resolved.ledger.len(), 2);
    assert!(resolved.searched.iter().all(|w| w.status == "wanted"));
    assert_eq!(resolved.searched.len(), 2);
    assert_eq!(resolved.request_id, None);
}

#[test]
fn a_title_nobody_monitors_is_named_by_the_rows_it_has() {
    let host = host();
    let unmonitored = monitored(RequestKind::Movie, 5, "Dune", Some(2021));
    want(&host, &[wanted_row("m", &unmonitored, None, None, "wanted")]);

    let resolved = resolve(&host, &title(RequestKind::Movie, 5), SearchScope::Movie).unwrap();

    assert_eq!(resolved.title, "Dune");
    assert_eq!(resolved.year, Some(2021));
}

#[test]
fn a_title_with_an_open_request_carries_the_request() {
    let host = host();
    show_ledger(&host, None);
    approve(&host, "r1", RequestKind::Show, 1);

    let resolved = resolve(&host, &title(RequestKind::Show, 1), SearchScope::All).unwrap();

    assert_eq!(resolved.request_id.as_deref(), Some("r1"));
}

#[test]
fn a_season_the_ledger_already_covers_adds_no_preview_rows() {
    let host = host();
    show_ledger(&host, None);

    let resolved = resolve(
        &host,
        &title(RequestKind::Show, 1),
        SearchScope::Season { season: 1 },
    )
    .unwrap();

    assert_eq!(resolved.searched.len(), 2);
}

#[test]
fn a_requests_search_reads_the_ledger_it_was_approved_with() {
    let host = host();
    approve(&host, "r1", RequestKind::Show, 1);
    show_ledger(&host, Some("r1"));

    let resolved = resolve(&host, &Subject::request("r1"), SearchScope::All).unwrap();

    assert_eq!(resolved.request_id.as_deref(), Some("r1"));
    assert_eq!(resolved.tmdb_id, 1);
    assert_eq!(resolved.ledger.len(), 2);
    assert!(resolved.searched.iter().all(|w| w.status == "wanted"));
}

#[test]
fn a_season_of_a_request_the_ledger_covers_is_not_previewed() {
    let host = host();
    approve(&host, "r1", RequestKind::Show, 1);
    show_ledger(&host, Some("r1"));

    let resolved = resolve(
        &host,
        &Subject::request("r1"),
        SearchScope::Season { season: 1 },
    )
    .unwrap();

    assert_eq!(resolved.searched.len(), 2);
}

#[test]
fn a_request_nobody_filed_is_not_found() {
    let host = host();

    let err = resolve(&host, &Subject::request("ghost"), SearchScope::All).err();

    assert_eq!(err.unwrap().to_string(), "request not found");
}

#[test]
fn a_search_past_the_ledger_fails_when_tmdb_cannot_be_asked() {
    let host = host();
    show_ledger(&host, None);
    approve(&host, "r1", RequestKind::Show, 1);

    let second_season = SearchScope::Season { season: 2 };
    let off_the_ledger = resolve(&host, &title(RequestKind::Show, 1), second_season);
    let not_yet_approved = resolve(&host, &Subject::request("r1"), SearchScope::All);

    assert!(off_the_ledger.is_err());
    assert!(not_yet_approved.is_err());
}

#[test]
#[cfg_attr(target_family = "wasm", ignore = "a component holds no socket")]
fn a_season_the_ledger_misses_is_searched_as_tmdb_lists_it() {
    let host = host().with_tmdb_key("k");
    show_ledger(&host, None);
    let _tmdb = FakeTmdb::start(|path| match path {
        "/tv/1" => (200, json!({ "name": "Show", "seasons": [{ "season_number": 2 }] })),
        _ => (200, json!({ "episodes": [{ "episode_number": 1, "name": "Return" }] })),
    });

    let second_season = SearchScope::Season { season: 2 };
    let resolved = resolve(&host, &title(RequestKind::Show, 1), second_season).unwrap();

    let last = resolved.searched.last().unwrap();
    assert_eq!((last.season, last.episode), (Some(2), Some(1)));
}

#[test]
fn a_season_the_ledger_misses_is_not_covered() {
    let show = monitored(RequestKind::Show, 9, "Show", Some(2020));
    let rows = [wanted_row("e1", &show, Some(1), Some(1), "wanted")];

    assert!(covers(&rows, SearchScope::Season { season: 1 }));
    assert!(!covers(&rows, SearchScope::Season { season: 2 }));
    assert!(covers(&rows, SearchScope::All));
    assert!(!covers(&[], SearchScope::All));
}

#[test]
fn only_the_previews_the_ledger_has_no_row_for_are_added() {
    let show = monitored(RequestKind::Show, 9, "Show", Some(2020));
    let row = |id: &str, episode: u32| wanted_row(id, &show, Some(1), Some(episode), "wanted");
    let mut rows = vec![row("held", 1)];

    add_missing(&mut rows, vec![row("again", 1), row("new", 2)]);

    let ids: Vec<&str> = rows.iter().map(|w| w.id.as_str()).collect();
    assert_eq!(ids, ["held", "new"]);
}

#[test]
fn a_title_takes_its_name_from_the_monitored_title_before_its_rows() {
    let show = monitored(RequestKind::Show, 9, "Monitored", None);
    let sampled = monitored(RequestKind::Show, 9, "Sampled", Some(2020));
    let sample = wanted_row("e1", &sampled, Some(1), Some(1), "wanted");

    assert_eq!(
        name_of(Some(show), Some(&sample)),
        ("Monitored".to_string(), Some(2020))
    );
    assert_eq!(
        name_of(None, Some(&sample)),
        ("Sampled".to_string(), Some(2020))
    );
    assert_eq!(name_of(None, None), (String::new(), None));
}
