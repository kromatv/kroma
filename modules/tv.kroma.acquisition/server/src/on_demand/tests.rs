use std::sync::{Arc, Mutex};

use kroma::host::testing::StubHost;
use kroma::testing::blocking;

use super::queue::{self, Ask};
use super::*;
use crate::search::best::test_world::{host, hold_file, monitor, monitored, want, wanted_row, Fakes};

mod units;

const DUNE_1080: &str = "Dune.2021.1080p.BluRay.x264-GRP";
const DUNE_720: &str = "Dune.2021.720p.WEB-DL.x264-GRP";

fn dune() -> kroma::domain::MonitoredTitle {
    monitored(RequestKind::Movie, 2, "Dune", Some(2021))
}

async fn wanting_dune(fakes: &Fakes) -> StubHost {
    let host = host(fakes).await;
    let film = dune();
    monitor(&host, &film);
    want(&host, &[wanted_row("m1", &film, None, None, "wanted")]);
    host
}

fn ask_for_dune(host: &StubHost) {
    let ask = Ask {
        kind: RequestKind::Movie,
        tmdb_id: 2,
        units: Vec::new(),
    };
    queue::push(host.store(), &ask, 1).unwrap();
}

fn logged() -> (Arc<Mutex<Vec<String>>>, impl Fn(String)) {
    let lines = Arc::new(Mutex::new(Vec::new()));
    let sink = lines.clone();
    (lines, move |line| sink.lock().unwrap().push(line))
}

async fn drained(host: StubHost) -> (AutoSummary, Vec<String>) {
    blocking(move || {
        let (lines, log) = logged();
        let summary = drain_queue(&host, &log).unwrap();
        let lines = lines.lock().unwrap().clone();
        (summary, lines)
    })
    .await
}

async fn swept(host: StubHost) -> (AutoSummary, Vec<String>) {
    blocking(move || {
        let (lines, log) = logged();
        let summary = sweep_cutoff(&host, &log).unwrap();
        let lines = lines.lock().unwrap().clone();
        (summary, lines)
    })
    .await
}

#[tokio::test]
async fn a_queued_title_is_searched_and_its_missing_film_grabbed() {
    let fakes = Fakes::new().offering(&[DUNE_1080]);
    let host = wanting_dune(&fakes).await;
    ask_for_dune(&host);

    let (summary, _) = drained(host).await;

    assert_eq!((summary.titles, summary.grabbed), (1, 1));
    assert_eq!(fakes.grabbed_rows(), [["m1"]]);
}

#[tokio::test]
async fn a_span_release_is_grabbed_once_for_every_missing_episode_it_holds() {
    let fakes = Fakes::new().offering(&["Show.S01E01-E03.1080p.BluRay.x264-GRP"]);
    let host = host(&fakes).await;
    let show = monitored(RequestKind::Show, 7, "Show", None);
    monitor(&host, &show);
    let missing = ["a", "b", "c"]
        .into_iter()
        .zip(1..)
        .map(|(id, episode)| wanted_row(id, &show, Some(1), Some(episode), "wanted"));
    want(&host, &missing.collect::<Vec<_>>());
    let ask = Ask {
        kind: RequestKind::Show,
        tmdb_id: 7,
        units: Vec::new(),
    };
    queue::push(host.store(), &ask, 1).unwrap();

    let (summary, _) = drained(host).await;

    assert_eq!(summary.grabbed, 1);
    assert_eq!(fakes.grabbed_rows(), [["a", "b", "c"]]);
}

#[tokio::test]
async fn a_search_skips_a_pack_overlapping_an_episode_already_downloading() {
    let fakes = Fakes::new().offering(&["Show.S01E17-E20.720p.WEB-DL.x264-GRP"]);
    let host = host(&fakes).await;
    let show = monitored(RequestKind::Show, 7, "Show", None);
    monitor(&host, &show);
    let rows = [
        wanted_row("a", &show, Some(1), Some(17), "grabbed"),
        wanted_row("b", &show, Some(1), Some(18), "wanted"),
    ];
    want(&host, &rows);
    let ask = Ask {
        kind: RequestKind::Show,
        tmdb_id: 7,
        units: Vec::new(),
    };
    queue::push(host.store(), &ask, 1).unwrap();

    let (summary, _) = drained(host).await;

    assert_eq!(summary.grabbed, 0);
    assert!(fakes.grabbed_rows().is_empty());
}

#[tokio::test]
async fn an_empty_queue_says_nothing_is_waiting() {
    let fakes = Fakes::new();
    let host = host(&fakes).await;

    let (summary, lines) = drained(host).await;

    assert_eq!(summary.titles, 0);
    assert_eq!(lines, ["no title is waiting to be searched"]);
}

#[tokio::test]
async fn a_title_with_nothing_missing_is_reported_and_not_searched() {
    let fakes = Fakes::new().offering(&[DUNE_1080]);
    let host = host(&fakes).await;
    monitor(&host, &dune());
    ask_for_dune(&host);

    let (summary, lines) = drained(host).await;

    assert_eq!(summary.targets, 0);
    assert!(lines.iter().any(|l| l == "nothing is missing on title 2"), "{lines:?}");
}

#[tokio::test]
async fn a_queue_drained_with_no_indexer_says_to_configure_one() {
    let mut fakes = Fakes::new();
    fakes.indexers.clear();
    let host = wanting_dune(&fakes).await;
    ask_for_dune(&host);

    let (summary, lines) = drained(host).await;

    assert_eq!(summary.titles, 0);
    assert!(lines.iter().any(|l| l.starts_with("no enabled indexer")), "{lines:?}");
}

#[tokio::test]
async fn a_queue_drained_with_no_indexer_module_says_none_answered() {
    let host = StubHost::with_core(kroma::db::testing::temp_pool("acq-od"));
    crate::rules::schema::install(host.store());
    ask_for_dune(&host);

    let (_, lines) = drained(host).await;

    assert!(lines.iter().any(|l| l.starts_with("no indexer answered")), "{lines:?}");
}

#[tokio::test]
async fn a_drain_started_while_another_search_runs_does_nothing() {
    let fakes = Fakes::new().offering(&[DUNE_1080]);
    let host = wanting_dune(&fakes).await;
    ask_for_dune(&host);
    let held = lease::SEARCH
        .claim(host.store(), now_ms())
        .unwrap()
        .expect("a free search");

    let (summary, lines) = drained(host).await;

    drop(held);
    assert_eq!(summary.titles, 0);
    assert_eq!(lines, ["another search is already running"]);
}

#[tokio::test]
async fn a_cutoff_sweep_upgrades_a_title_held_below_its_cutoff() {
    let fakes = Fakes::new().offering(&[DUNE_720, DUNE_1080]);
    let host = host(&fakes).await;
    let film = dune();
    monitor(&host, &film);
    want(&host, &[wanted_row("m1", &film, None, None, "available")]);
    hold_file(&host, &film, None, None, "Dune.2021.720p.WEB-DL.x264-GRP.mkv");

    let (summary, lines) = swept(host).await;

    assert_eq!(summary.upgrades, 1);
    assert_eq!(fakes.grabbed_titles(), [DUNE_1080]);
    assert_eq!(lines.last().unwrap(), "1 target(s) searched, 1 upgrade(s)");
}

#[tokio::test]
async fn a_cutoff_sweep_with_no_indexer_searches_nothing() {
    let mut fakes = Fakes::new();
    fakes.indexers.clear();
    let host = host(&fakes).await;

    let (summary, _) = swept(host).await;

    assert_eq!(summary.targets, 0);
}

#[tokio::test]
async fn a_cutoff_sweep_started_while_another_runs_does_nothing() {
    let fakes = Fakes::new();
    let host = host(&fakes).await;
    let held = lease::SEARCH
        .claim(host.store(), now_ms())
        .unwrap()
        .expect("a free search");

    let (_, lines) = swept(host).await;

    drop(held);
    assert_eq!(lines, ["another search is already running"]);
}

#[tokio::test]
async fn an_episode_still_downloading_leaves_the_others_free_to_grab() {
    let fakes = Fakes::new().offering(&["Show.S01E19.1080p.WEB-DL.x264-GRP"]);
    let host = host(&fakes).await;
    let show = monitored(RequestKind::Show, 7, "Show", None);
    monitor(&host, &show);
    let rows = [
        wanted_row("a", &show, Some(1), Some(17), "grabbed"),
        wanted_row("b", &show, Some(1), Some(19), "wanted"),
    ];
    want(&host, &rows);
    let ask = Ask {
        kind: RequestKind::Show,
        tmdb_id: 7,
        units: Vec::new(),
    };
    queue::push(host.store(), &ask, 1).unwrap();

    let (summary, _) = drained(host).await;

    assert_eq!(summary.grabbed, 1);
    assert_eq!(fakes.grabbed_rows(), [["b"]]);
}

#[tokio::test]
async fn a_span_grabbed_for_a_missing_episode_takes_no_row_already_held() {
    let fakes = Fakes::new().offering(&["Show.S01E17-E18.1080p.WEB-DL.x264-GRP"]);
    let host = host(&fakes).await;
    let show = monitored(RequestKind::Show, 7, "Show", None);
    monitor(&host, &show);
    let rows = [
        wanted_row("a", &show, Some(1), Some(17), "wanted"),
        wanted_row("b", &show, Some(1), Some(18), "available"),
    ];
    want(&host, &rows);
    hold_file(
        &host,
        &show,
        Some(1),
        Some(18),
        "Show.S01E18.1080p.WEB-DL.x264-GRP.mkv",
    );
    let ask = Ask {
        kind: RequestKind::Show,
        tmdb_id: 7,
        units: Vec::new(),
    };
    queue::push(host.store(), &ask, 1).unwrap();

    let (summary, _) = drained(host).await;

    assert_eq!(summary.grabbed, 1);
    assert_eq!(fakes.grabbed_rows(), [["a"]]);
}
