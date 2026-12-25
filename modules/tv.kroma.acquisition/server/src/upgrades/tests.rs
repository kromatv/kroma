use kroma::domain::RequestKind;
use kroma::host::testing::StubHost;
use kroma::testing::blocking;

use super::*;
use crate::search::best::test_world::{
    following, host, hold_file, monitor, monitored, want, wanted_row, Fakes,
};

mod spans;

const DUNE_1080: &str = "Dune.2021.1080p.BluRay.x264-GRP";
const DUNE_720: &str = "Dune.2021.720p.WEB-DL.x264-GRP";

async fn held_720(fakes: &Fakes) -> StubHost {
    let host = host(fakes).await;
    let film = monitored(RequestKind::Movie, 2, "Dune", Some(2021));
    monitor(&host, &film);
    want(&host, &[wanted_row("m1", &film, None, None, "available")]);
    hold_file(&host, &film, None, None, "Dune.2021.720p.WEB-DL.x264-GRP.mkv");
    host
}

async fn pass(host: StubHost, sweep: Sweep, cancelled: bool) -> AutoSummary {
    pass_from(host, sweep, cancelled, AutoSummary::default()).await
}

async fn pass_from(
    host: StubHost,
    sweep: Sweep,
    cancelled: bool,
    mut summary: AutoSummary,
) -> AutoSummary {
    blocking(move || {
        let book = crate::rules::load(&host).unwrap();
        let indexers = crate::peers::indexers::enabled(&host).unwrap();
        let log = |_: String| {};
        let stop = move || cancelled;
        let pass = Pass {
            state: &host,
            indexers: &indexers,
            book: &book,
            log: &log,
            cancelled: &stop,
            searching: &|| {},
            held: &[],
        };
        upgrade_pass(&pass, &mut summary, sweep).unwrap();
        summary
    })
    .await
}

#[test]
fn only_a_better_copy_counts_as_an_upgrade() {
    assert!(upgrades(Verdict::Upgrade(kroma_scene::Reason::Formats)));
    assert!(upgrades(Verdict::Beside(kroma_scene::Reason::Formats)));
    assert!(!upgrades(Verdict::Fill));
}

#[tokio::test]
async fn a_film_held_below_its_cutoff_is_upgraded_from_a_better_release() {
    let fakes = Fakes::new().offering(&[DUNE_720, DUNE_1080]);
    let host = held_720(&fakes).await;

    let summary = pass(host, Sweep::scheduled(), false).await;

    assert_eq!(summary.upgrades, 1);
    assert_eq!(fakes.grabbed_titles(), [DUNE_1080]);
    assert_eq!(fakes.grabbed_rows(), [["m1"]]);
}

#[tokio::test]
async fn a_film_with_no_better_release_on_offer_is_searched_and_left() {
    let fakes = Fakes::new().offering(&[DUNE_720]);
    let host = held_720(&fakes).await;

    let summary = pass(host, Sweep::scheduled(), false).await;

    assert_eq!((summary.targets, summary.upgrades), (1, 0));
    assert!(fakes.grabbed_titles().is_empty());
}

#[tokio::test]
async fn a_film_already_at_its_cutoff_spends_no_search() {
    let fakes = Fakes::new().offering(&[DUNE_1080]);
    let host = host(&fakes).await;
    let film = monitored(RequestKind::Movie, 2, "Dune", Some(2021));
    monitor(&host, &film);
    want(&host, &[wanted_row("m1", &film, None, None, "available")]);
    hold_file(&host, &film, None, None, "Dune.2021.1080p.BluRay.x264-GRP.mkv");

    let summary = pass(host, Sweep::scheduled(), false).await;

    assert_eq!(summary.targets, 0);
}

#[tokio::test]
async fn a_title_with_nothing_on_disk_is_not_an_upgrade_candidate() {
    let fakes = Fakes::new().offering(&[DUNE_1080]);
    let host = host(&fakes).await;
    let film = monitored(RequestKind::Movie, 2, "Dune", Some(2021));
    monitor(&host, &film);
    want(&host, &[wanted_row("m1", &film, None, None, "wanted")]);

    let summary = pass(host, Sweep::scheduled(), false).await;

    assert_eq!(summary.targets, 0);
}

#[tokio::test]
async fn a_scheduled_pass_waits_out_a_title_it_just_searched() {
    let fakes = Fakes::new().offering(&[DUNE_720]);
    let host = held_720(&fakes).await;
    pass(host.clone(), Sweep::scheduled(), false).await;

    let second = pass(host, Sweep::scheduled(), false).await;

    assert_eq!(second.targets, 0);
}

#[tokio::test]
async fn a_search_now_pass_ignores_the_wait() {
    let fakes = Fakes::new().offering(&[DUNE_720]);
    let host = held_720(&fakes).await;
    pass(host.clone(), Sweep::scheduled(), false).await;

    let second = pass(host, Sweep::now(), false).await;

    assert_eq!(second.targets, 1);
}

#[tokio::test]
async fn a_cancelled_pass_searches_nothing() {
    let fakes = Fakes::new().offering(&[DUNE_1080]);
    let host = held_720(&fakes).await;

    let summary = pass(host, Sweep::now(), true).await;

    assert_eq!(summary.targets, 0);
    assert!(fakes.grabbed_titles().is_empty());
}

#[tokio::test]
async fn a_failed_upgrade_grab_is_reported_not_counted() {
    let mut fakes = Fakes::new().offering(&[DUNE_1080]);
    fakes.grab_error = Some("engine down".into());
    let host = held_720(&fakes).await;

    let summary = pass(host, Sweep::scheduled(), false).await;

    assert_eq!(summary.upgrades, 0);
    assert_eq!(summary.errors.len(), 1);
    assert!(summary.errors[0].starts_with("upgrade grab failed"), "{:?}", summary.errors);
}

#[tokio::test]
async fn an_upgrade_does_not_grab_a_pack_already_downloading() {
    let fakes = Fakes::new().offering(&["Show.S01E17-E20.1080p.BluRay.x264-GRP"]);
    let host = host(&fakes).await;
    let show = monitored(RequestKind::Show, 1, "Show", None);
    monitor(&host, &show);
    let rows = [
        wanted_row("a", &show, Some(1), Some(17), "grabbed"),
        wanted_row("b", &show, Some(1), Some(18), "available"),
    ];
    want(&host, &rows);
    hold_file(&host, &show, Some(1), Some(18), "Show.S01E18.720p.WEB-DL.mkv");

    let summary = pass(host, Sweep::scheduled(), false).await;

    assert_eq!(summary.upgrades, 0);
    assert!(fakes.grabbed_rows().is_empty());
}

fn season_one_in_720p(host: &StubHost, listed: u32) {
    let show = monitored(RequestKind::Show, 1, "Show", None);
    monitor(host, &following(&show, listed));
    want(
        host,
        &[
            wanted_row("a", &show, Some(1), Some(1), "available"),
            wanted_row("b", &show, Some(1), Some(2), "available"),
        ],
    );
    hold_file(host, &show, Some(1), Some(1), "Show.S01E01.720p.WEB-DL.x264-GRP.mkv");
    hold_file(host, &show, Some(1), Some(2), "Show.S01E02.720p.WEB-DL.x264-GRP.mkv");
}

#[tokio::test]
async fn a_season_held_below_its_cutoff_is_upgraded_by_its_pack() {
    let fakes = Fakes::new().offering(&["Show.S01.1080p.BluRay.x264-GRP"]);
    let host = host(&fakes).await;
    season_one_in_720p(&host, 2);

    let summary = pass(host, Sweep::scheduled(), false).await;

    assert_eq!(summary.upgrades, 1);
    assert_eq!(fakes.grabbed_rows(), [["a", "b"]]);
}

#[tokio::test]
async fn a_season_with_an_episode_switched_off_is_upgraded_one_episode_at_a_time() {
    let fakes = Fakes::new().offering(&[
        "Show.S01.1080p.BluRay.x264-GRP",
        "Show.S01E02.1080p.BluRay.x264-GRP",
    ]);
    let host = host(&fakes).await;
    season_one_in_720p(&host, 3);

    let summary = pass(host, Sweep::scheduled(), false).await;

    assert_eq!((summary.targets, summary.upgrades), (2, 1));
    assert_eq!(fakes.grabbed_rows(), [["b"]]);
}

#[tokio::test]
async fn a_title_whose_search_breaks_is_reported_and_the_pass_goes_on() {
    let fakes = Fakes::new().offering(&[DUNE_1080]);
    let host = held_720(&fakes).await;
    host.db().get().unwrap().execute_batch("DROP TABLE wanted").unwrap();

    let summary = pass(host, Sweep::scheduled(), false).await;

    assert_eq!(summary.errors.len(), 1);
    assert!(summary.errors[0].starts_with("upgrade search failed for Dune"), "{:?}", summary.errors);
}

#[tokio::test]
async fn a_title_stops_at_the_pass_target_budget() {
    let fakes = Fakes::new().offering(&["Show.S01E01.1080p.BluRay.x264-GRP"]);
    let host = host(&fakes).await;
    let show = monitored(RequestKind::Show, 1, "Show", None);
    monitor(&host, &show);
    want(
        &host,
        &[
            wanted_row("a", &show, Some(1), Some(1), "available"),
            wanted_row("b", &show, Some(1), Some(2), "available"),
            wanted_row("c", &show, Some(1), Some(3), "available"),
        ],
    );
    hold_file(&host, &show, Some(1), Some(1), "Show.S01E01.720p.WEB-DL.x264-GRP.mkv");
    hold_file(&host, &show, Some(1), Some(2), "Show.S01E02.720p.WEB-DL.x264-GRP.mkv");
    hold_file(&host, &show, Some(1), Some(3), "Show.S01E03.1080p.BluRay.x264-GRP.mkv");
    let nearly_full = AutoSummary {
        targets: MAX_TARGETS - 1,
        ..AutoSummary::default()
    };

    let summary = pass_from(host, Sweep::scheduled(), false, nearly_full).await;

    assert_eq!(summary.targets, MAX_TARGETS);
}
