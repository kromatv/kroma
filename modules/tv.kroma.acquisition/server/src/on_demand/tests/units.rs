use super::*;

fn row(id: &str, season: Option<u32>, episode: Option<u32>, status: &str) -> WantedRow {
    WantedRow {
        id: id.into(),
        request_id: None,
        kind: if season.is_some() { "episode" } else { "movie" }.into(),
        tmdb_id: 7,
        imdb_id: None,
        title: "T".into(),
        year: None,
        season,
        episode,
        air_date: None,
        status: status.into(),
        last_search_at: None,
    }
}

#[test]
fn an_empty_selection_takes_every_unit_of_the_title() {
    let open = row("a", Some(1), Some(1), "wanted");

    assert!(asked_for(&open, &[]));
}

#[test]
fn a_selection_takes_the_units_it_names_and_no_others() {
    let picked = Unit {
        season: Some(1),
        episode: Some(2),
    };

    assert!(asked_for(&row("b", Some(1), Some(2), "wanted"), &[picked]));
    assert!(!asked_for(&row("a", Some(1), Some(1), "wanted"), &[picked]));
}

#[test]
fn a_film_is_named_by_a_unit_with_neither_season_nor_episode() {
    let film = Unit {
        season: None,
        episode: None,
    };

    assert!(asked_for(&row("m", None, None, "wanted"), &[film]));
}

#[test]
fn a_unit_arrives_under_the_keys_the_page_sends() {
    let body = serde_json::json!({ "season": 1, "episode": 3 });

    let unit: Unit = serde_json::from_value(body).unwrap();

    assert_eq!(unit.season, Some(1));
    assert_eq!(unit.episode, Some(3));
}

#[test]
fn a_unit_that_names_a_season_only_leaves_the_episode_out() {
    let unit: Unit = serde_json::from_value(serde_json::json!({ "season": 2 })).unwrap();

    assert_eq!(unit.season, Some(2));
    assert_eq!(unit.episode, None);
}

#[tokio::test]
async fn the_missing_units_of_a_title_are_those_a_page_can_still_ask_for() {
    let fakes = Fakes::new();
    let host = host(&fakes).await;
    let show = monitored(RequestKind::Show, 1, "Show", None);
    monitor(&host, &show);
    want(
        &host,
        &[
            wanted_row("a", &show, Some(1), Some(1), "wanted"),
            wanted_row("b", &show, Some(1), Some(2), "wanted"),
            wanted_row("c", &show, Some(1), Some(3), "available"),
        ],
    );
    let second = Unit {
        season: Some(1),
        episode: Some(2),
    };

    let (all, one) = blocking(move || {
        (
            missing_units(&host, RequestKind::Show, 1, &[]).unwrap(),
            missing_units(&host, RequestKind::Show, 1, &[second]).unwrap(),
        )
    })
    .await;

    assert_eq!((all, one), (2, 1));
}
