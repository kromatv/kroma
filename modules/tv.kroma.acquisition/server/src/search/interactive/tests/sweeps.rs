use kroma::db;
use kroma::domain::{MonitoredTitle, RequestKind, RequestStatus};
use kroma::host::testing::StubHost;
use kroma::testing::blocking;

use super::*;
use crate::search::best::test_world::{
    hold_file, host, monitor, monitored, want, wanted_row, Fakes,
};

const DUNE_1080: &str = "Dune.2021.1080p.BluRay.x264-GRP";
const DUNE_720: &str = "Dune.2021.720p.WEB-DL.x264-GRP";

fn dune() -> MonitoredTitle {
    monitored(RequestKind::Movie, 2, "Dune", Some(2021))
}

fn title() -> Subject {
    Subject::Title {
        kind: RequestKind::Movie,
        tmdb_id: 2,
    }
}

async fn wanting_dune(fakes: &Fakes) -> StubHost {
    let host = host(fakes).await;
    monitor(&host, &dune());
    want(&host, &[wanted_row("m1", &dune(), None, None, "wanted")]);
    host
}

fn file_request(host: &StubHost, status: RequestStatus) {
    let request = db::NewRequest {
        id: "r1".into(),
        kind: RequestKind::Movie,
        tmdb_id: 2,
        title: "Dune".into(),
        year: Some(2021),
        status,
        ..db::NewRequest::default()
    };
    db::insert_request(host.db(), &request, 1).unwrap();
}

async fn search_for(host: &StubHost, kind: RequestKind, tmdb_id: u64) -> InteractiveSearchView {
    let host = host.clone();
    let subject = Subject::Title { kind, tmdb_id };
    blocking(move || interactive_search(&host, &subject, SearchScope::All).unwrap()).await
}

async fn grab(host: &StubHost, subject: Subject, guid: &'static str) -> Result<String, String> {
    let host = host.clone();
    blocking(move || {
        grab_cached(&host, &subject, SearchScope::All, guid, "idx1")
            .map(|row| row.id)
            .map_err(|error| error.to_string())
    })
    .await
}

#[tokio::test]
async fn a_show_with_nothing_aired_asks_no_indexer_and_still_lists_them() {
    let host = host(&Fakes::new().offering(&["Show.S01E01.1080p.WEB"])).await;
    let show = monitored(RequestKind::Show, 1, "Show", None);
    monitor(&host, &show);
    let mut unaired = wanted_row("a", &show, Some(1), Some(1), "wanted");
    unaired.air_date = Some("2999-01-01".into());
    want(&host, &[unaired]);

    let view = search_for(&host, RequestKind::Show, 1).await;

    assert!(view.releases.is_empty());
    assert_eq!(view.indexers.len(), 1);
}

#[tokio::test]
async fn a_release_blocklisted_for_the_title_is_listed_last_and_refused() {
    let host = wanting_dune(&Fakes::new().offering(&[DUNE_1080, DUNE_720])).await;
    crate::rules::blocklist::add(
        host.store(),
        &crate::rules::blocklist::Blocked {
            id: "b1".into(),
            kind: crate::wire::Kind(RequestKind::Movie),
            tmdb_id: 2,
            release_title: DUNE_1080.into(),
            info_hash: None,
            indexer_id: None,
            reason: "stalled".into(),
            added_at: 0,
        },
    )
    .unwrap();

    let view = search_for(&host, RequestKind::Movie, 2).await;

    let listed: Vec<(&str, bool)> = view
        .releases
        .iter()
        .map(|release| (release.title.as_str(), release.score.is_some()))
        .collect();
    assert_eq!(listed, [(DUNE_720, true), (DUNE_1080, false)]);
    assert_eq!(
        view.releases[1].rejected.as_deref(),
        Some("blocklist: an earlier grab of this release failed")
    );
}

#[tokio::test]
async fn a_release_better_than_the_file_held_is_shown_as_an_upgrade() {
    let host = wanting_dune(&Fakes::new().offering(&[DUNE_1080])).await;
    hold_file(
        &host,
        &dune(),
        None,
        None,
        "Dune.2021.720p.WEB-DL.x264-GRP.mkv",
    );

    let view = search_for(&host, RequestKind::Movie, 2).await;

    assert!(view.releases[0].upgrade);
}

#[tokio::test]
async fn a_grab_with_no_search_before_it_searches_first() {
    let fakes = Fakes::new().offering(&[DUNE_1080]);
    let host = wanting_dune(&fakes).await;

    let grabbed = grab(&host, title(), DUNE_1080).await;

    assert_eq!(grabbed, Ok("dl1".to_string()));
    assert_eq!(fakes.grabbed_titles(), [DUNE_1080]);
    assert_eq!(fakes.grabbed_rows(), [["m1"]]);
}

#[tokio::test]
async fn a_search_that_cannot_be_kept_for_its_grab_still_answers() {
    let host = wanting_dune(&Fakes::new().offering(&[DUNE_1080])).await;
    host.store().write("DROP TABLE search_results", []).unwrap();

    let view = search_for(&host, RequestKind::Movie, 2).await;

    assert_eq!(view.releases[0].title, DUNE_1080);
}

#[tokio::test]
async fn a_release_no_indexer_offers_anymore_asks_for_a_new_search() {
    let host = wanting_dune(&Fakes::new().offering(&[DUNE_1080])).await;

    let grabbed = grab(&host, title(), "gone").await;

    assert_eq!(
        grabbed,
        Err("release not found on the indexer anymore; run the search again".to_string())
    );
}

#[tokio::test]
async fn a_release_with_no_link_cannot_be_grabbed() {
    let mut fakes = Fakes::new().offering(&[DUNE_1080]);
    fakes.releases[0]["magnet"] = serde_json::Value::Null;
    let host = wanting_dune(&fakes).await;

    let grabbed = grab(&host, title(), DUNE_1080).await;

    assert_eq!(
        grabbed,
        Err("release has no magnet or download link".to_string())
    );
    assert!(fakes.grabbed_titles().is_empty());
}

#[tokio::test]
async fn a_worse_copy_the_profile_keeps_beside_is_marked_for_its_import() {
    let fakes = Fakes::new().offering(&["Dune.2021.720p.WEB-DL.DV.HDR.x265-GRP"]);
    let host = wanting_dune(&fakes).await;
    hold_file(
        &host,
        &dune(),
        None,
        None,
        "Dune.2021.1080p.BluRay.x264-GRP.mkv",
    );
    let mut profile = crate::rules::load(&host).unwrap().profile(None).clone();
    profile.add_beside = true;
    profile.upgrade_until_score = 10_000;
    crate::rules::store::save_profile(host.store(), &profile, 1).unwrap();

    let grabbed = grab(&host, title(), "Dune.2021.720p.WEB-DL.DV.HDR.x265-GRP").await;

    assert_eq!(grabbed, Ok("dl1".to_string()));
    assert!(crate::rules::store::is_beside(host.store(), "dl1").unwrap());
}

async fn wanting_dune_for_a_request(fakes: &Fakes, status: RequestStatus) -> StubHost {
    let host = host(fakes).await;
    file_request(&host, status);
    let mut row = wanted_row("m1", &dune(), None, None, "wanted");
    row.request_id = Some("r1".into());
    want(&host, &[row]);
    host
}

#[tokio::test]
async fn a_grab_for_an_approved_request_names_the_request() {
    let fakes = Fakes::new().offering(&[DUNE_1080]);
    let host = wanting_dune_for_a_request(&fakes, RequestStatus::Approved).await;

    let grabbed = grab(&host, Subject::request("r1"), DUNE_1080).await;

    assert_eq!(grabbed, Ok("dl1".to_string()));
    assert_eq!(fakes.grabs.lock().unwrap()[0]["request_id"], "r1");
}

#[tokio::test]
async fn a_pending_request_that_cannot_be_approved_grabs_nothing() {
    let fakes = Fakes::new().offering(&[DUNE_1080]);
    let host = wanting_dune_for_a_request(&fakes, RequestStatus::Pending).await;

    let grabbed = grab(&host, Subject::request("r1"), DUNE_1080).await;

    assert!(grabbed.is_err());
    assert!(fakes.grabbed_titles().is_empty());
}
