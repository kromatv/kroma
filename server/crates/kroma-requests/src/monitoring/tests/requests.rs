use super::*;
use crate::lifecycle::test_fixtures::{ep, req, user};
use crate::model::{CreateRequestBody, MediaRequest, Permission};

#[test]
fn a_request_for_one_season_monitors_that_season_and_no_new_one() {
    let host = host();
    let _tmdb = tmdb();
    let asked = MediaRequest {
        tmdb_id: SHOW,
        seasons: Some(vec![2]),
        ..req(RequestKind::Show, RequestStatus::Approved)
    };
    let detail = title::fetch_detail(&host, RequestKind::Show, SHOW).unwrap();

    monitor_for_request(&host, &asked, &detail).unwrap();

    let title = monitored(&host, RequestKind::Show, SHOW).unwrap();
    assert_eq!(title.seasons, [2]);
    assert!(!title.monitor_new_seasons);
}

#[test]
fn a_preset_keeps_what_an_open_request_asked_for_and_drops_what_a_finished_one_did() {
    for (status, kept) in [
        ("approved", vec![(Some(1), Some(1)), (Some(2), Some(1))]),
        ("available", vec![(Some(1), Some(1))]),
        ("denied", vec![(Some(1), Some(1))]),
        ("failed", vec![(Some(1), Some(1))]),
    ] {
        let (host, _tmdb) = show_monitored(&with_preset(MonitorPreset::None));
        asked_for(&host, 2, 1);
        exec(&host, &format!("UPDATE requests SET status = '{status}'"));

        monitor_show(&host, &with_preset(MonitorPreset::Pilot));

        assert_eq!(held(&host), kept, "{status}");
    }
}

fn settled_request_for_season_one() -> (StubHost, FakeTmdb) {
    let (host, tmdb) = show_monitored(&with_preset(MonitorPreset::FirstSeason));
    asked_for(&host, 1, 1);
    exec(&host, "UPDATE requests SET status = 'available'");
    exec(&host, "UPDATE wanted SET status = 'available'");
    (host, tmdb)
}

fn a_day_later(host: &StubHost) {
    exec(host, "UPDATE monitored SET refreshed_at = 0");
    exec(host, "UPDATE requests SET last_refresh_at = 0");
    crate::lifecycle::refresh_pass(host).unwrap();
}

fn searches(host: &StubHost) -> usize {
    let jobs = host.jobs();
    jobs.iter()
        .filter(|(key, _)| *key == "acquisition.search")
        .count()
}

#[test]
fn an_episode_switched_off_after_its_request_was_met_stays_off() {
    let (host, _tmdb) = settled_request_for_season_one();
    set_episodes(&host, SHOW, &switches(&[], &[(1, 2, false)])).unwrap();

    a_day_later(&host);

    assert_eq!(held(&host), [(Some(1), Some(1))]);
    assert_eq!(searches(&host), 0);
}

#[test]
fn an_episode_announced_after_its_request_was_met_still_joins() {
    let (host, first) = settled_request_for_season_one();
    drop(first);
    let _later = refresh::later_tmdb(&[1]);

    a_day_later(&host);

    assert!(held(&host).contains(&(Some(1), Some(3))));
    assert_eq!(searches(&host), 1);
}

fn partly_delivered_request_for_season_one() -> (StubHost, FakeTmdb) {
    let (host, tmdb) = (host(), tmdb());
    approved(&host, Some(vec![1]), None);
    exec(
        &host,
        "UPDATE wanted SET status = 'available' WHERE episode = 1",
    );
    exec(&host, "UPDATE requests SET status = 'partially_available'");
    (host, tmdb)
}

#[test]
fn an_episode_an_open_request_has_received_is_switched_off_for_good() {
    let (host, _tmdb) = partly_delivered_request_for_season_one();
    set_episodes(&host, SHOW, &switches(&[], &[(1, 1, false)])).unwrap();
    let searched = searches(&host);

    a_day_later(&host);

    assert_eq!(held(&host), [(Some(1), Some(2))]);
    assert_eq!(searches(&host), searched);
}

#[test]
fn an_episode_an_open_request_waits_for_cannot_be_switched_off() {
    for status in ["wanted", "grabbed"] {
        let (host, _tmdb) = partly_delivered_request_for_season_one();
        exec(
            &host,
            &format!("UPDATE wanted SET status = '{status}' WHERE episode = 2"),
        );

        set_episodes(&host, SHOW, &switches(&[(1, false)], &[])).unwrap();

        assert_eq!(held(&host), [(Some(1), Some(2))], "{status}");
    }
}

#[test]
fn an_episode_a_preset_leaves_out_after_its_open_request_received_it_stays_out() {
    let (host, _tmdb) = (host(), tmdb());
    approved(&host, None, Some(vec![ep(1, 1), ep(2, 1)]));
    exec(
        &host,
        "UPDATE wanted SET status = 'available' WHERE season = 2",
    );
    monitor_show(&host, &with_preset(MonitorPreset::None));

    a_day_later(&host);

    assert_eq!(held(&host), [(Some(1), Some(1))]);
}

#[test]
fn an_episode_switched_off_with_its_season_leaves_the_season_known_whole() {
    let (host, _tmdb) = (host(), tmdb());
    approved(&host, None, Some(vec![ep(1, 1), ep(2, 1)]));
    exec(
        &host,
        "UPDATE wanted SET status = 'available' WHERE season = 2",
    );

    let title = set_episodes(&host, SHOW, &switches(&[(2, false)], &[])).unwrap();

    assert_eq!(title.known_episodes.get(&2), Some(&2));
    assert_eq!(held(&host), [(Some(1), Some(1))]);
}

#[test]
fn an_episode_announced_in_a_season_an_open_request_asked_for_joins_it() {
    let (host, first) = partly_delivered_request_for_season_one();
    set_episodes(&host, SHOW, &switches(&[], &[(1, 1, false)])).unwrap();
    drop(first);
    let _later = refresh::later_tmdb(&[1]);

    a_day_later(&host);

    assert_eq!(held(&host), [(Some(1), Some(2)), (Some(1), Some(3))]);
}

fn ask_again(host: &StubHost, seasons: Option<Vec<u32>>) {
    let someone = user("u2", vec![Permission::RequestsAuto]);
    let body = CreateRequestBody {
        kind: RequestKind::Show,
        tmdb_id: SHOW,
        seasons,
        episodes: None,
    };
    crate::lifecycle::create_request(host, &someone, &body).unwrap();
}

#[test]
fn asking_an_open_request_for_more_leaves_an_episode_switched_off_alone() {
    let (host, _tmdb) = partly_delivered_request_for_season_one();
    set_episodes(&host, SHOW, &switches(&[], &[(1, 1, false)])).unwrap();

    ask_again(&host, Some(vec![2]));

    assert_eq!(
        held(&host),
        [(Some(1), Some(2)), (Some(2), Some(1)), (Some(2), Some(2))]
    );
}

#[test]
fn asking_an_open_request_for_an_episode_switched_off_monitors_it_again() {
    let (host, _tmdb) = partly_delivered_request_for_season_one();
    set_episodes(&host, SHOW, &switches(&[], &[(1, 1, false)])).unwrap();

    ask_again(&host, None);

    assert!(held(&host).contains(&(Some(1), Some(1))));
}

fn approved(host: &StubHost, seasons: Option<Vec<u32>>, episodes: Option<Vec<EpisodeRef>>) {
    db::insert_request(
        host.db(),
        &db::NewRequest {
            id: "r1".into(),
            kind: RequestKind::Show,
            tmdb_id: SHOW,
            title: "Show".into(),
            seasons,
            episodes,
            status: RequestStatus::Pending,
            ..db::NewRequest::default()
        },
        1,
    )
    .unwrap();
    crate::lifecycle::approve_request(host, "r1", None).unwrap();
}

#[test]
fn an_episode_taken_out_of_a_request_does_not_come_back() {
    let (host, _tmdb) = (host(), tmdb());
    approved(&host, Some(vec![1]), None);

    let first = crate::model::RequestCoverage {
        seasons: None,
        episodes: Some(vec![ep(1, 1)]),
    };
    crate::lifecycle::set_coverage(&host, "r1", first).unwrap();
    a_day_later(&host);

    assert_eq!(held(&host), [(Some(1), Some(1))]);
}

#[test]
fn only_a_season_asked_for_whole_has_its_episodes_known() {
    let (host, _tmdb) = (host(), tmdb());

    approved(&host, Some(vec![1]), Some(vec![ep(2, 1)]));

    let title = monitored(&host, RequestKind::Show, SHOW).unwrap();
    assert_eq!(title.known_episodes, [(1, 2)].into());
    assert_eq!(held(&host).len(), 3);
}
