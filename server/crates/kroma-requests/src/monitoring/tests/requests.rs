use super::*;
use crate::lifecycle::test_fixtures::req;
use crate::model::MediaRequest;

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
        let host = host();
        let _tmdb = tmdb();
        monitor(
            &host,
            RequestKind::Show,
            SHOW,
            &with_preset(MonitorPreset::None),
            None,
        )
        .unwrap();
        asked_for(&host, 2, 1);
        exec(&host, &format!("UPDATE requests SET status = '{status}'"));

        monitor(
            &host,
            RequestKind::Show,
            SHOW,
            &with_preset(MonitorPreset::Pilot),
            None,
        )
        .unwrap();

        assert_eq!(held(&host), kept, "{status}");
    }
}
