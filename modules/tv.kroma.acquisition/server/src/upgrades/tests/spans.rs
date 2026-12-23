use super::*;

const TWELVE_HOURS_AND_A_BIT: i64 = 13 * 60 * 60 * 1000;

async fn show_holding(fakes: &Fakes, held: &[(u32, &str)]) -> StubHost {
    let host = host(fakes).await;
    let show = monitored(RequestKind::Show, 1, "Show", None);
    monitor(&host, &show);
    let rows: Vec<WantedRow> = held
        .iter()
        .map(|(episode, _)| {
            wanted_row(
                &format!("e{episode}"),
                &show,
                Some(1),
                Some(*episode),
                "available",
            )
        })
        .collect();
    want(&host, &rows);
    for (episode, file) in held {
        hold_file(&host, &show, Some(1), Some(*episode), file);
    }
    host
}

#[tokio::test]
async fn a_span_that_would_lower_another_episode_it_holds_is_not_an_upgrade() {
    let fakes = Fakes::new().offering(&["Show.S01E17-E18.1080p.WEB-DL.x264-GRP"]);
    let host = show_holding(
        &fakes,
        &[
            (17, "Show.S01E17.720p.WEB-DL.x264-GRP.mkv"),
            (18, "Show.S01E18.1080p.BluRay.REMUX.AVC-GRP.mkv"),
        ],
    )
    .await;

    let summary = pass(host.clone(), Sweep::scheduled(), false).await;

    assert_eq!(summary.upgrades, 0);
    assert!(fakes.grabbed_rows().is_empty());
    let later = now_ms() + TWELVE_HOURS_AND_A_BIT;
    assert!(!store::upgrade_due(host.store(), RequestKind::Show, 1, later).unwrap());
}

#[tokio::test]
async fn a_span_that_improves_every_episode_it_holds_upgrades_them_all_at_once() {
    let fakes = Fakes::new().offering(&["Show.S01E17-E18.1080p.BluRay.x264-GRP"]);
    let host = show_holding(
        &fakes,
        &[
            (17, "Show.S01E17.720p.WEB-DL.x264-GRP.mkv"),
            (18, "Show.S01E18.720p.WEB-DL.x264-GRP.mkv"),
            (19, "Show.S01E19.1080p.BluRay.REMUX.AVC-GRP.mkv"),
        ],
    )
    .await;

    let summary = pass(host, Sweep::scheduled(), false).await;

    assert_eq!(summary.upgrades, 1);
    assert_eq!(fakes.grabbed_rows(), [["e17", "e18"]]);
    assert_eq!(
        fakes.grabs.lock().unwrap()[0]["episodes"],
        serde_json::json!([17, 18])
    );
}
