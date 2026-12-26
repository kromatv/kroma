use super::*;
use crate::lifecycle::today_ymd;

mod due;

pub(super) fn later_tmdb(seasons: &[u32]) -> FakeTmdb {
    let seasons: Vec<serde_json::Value> = seasons
        .iter()
        .map(|n| json!({ "season_number": n }))
        .collect();
    FakeTmdb::start(move |path| match path {
        "/tv/77" => (
            200,
            json!({ "name": "Show", "status": "Returning Series", "seasons": seasons }),
        ),
        "/tv/77/season/1" => (
            200,
            json!({ "episodes": [episode(1, "2020-01-01"), episode(2, "2020-01-08"), episode(3, "2020-01-15")] }),
        ),
        "/tv/77/season/2" => (
            200,
            json!({ "episodes": [episode(1, "2021-01-01"), episode(2, "2999-01-01")] }),
        ),
        "/tv/77/season/3" => (200, json!({ "episodes": [episode(1, "2022-01-01")] })),
        _ => (404, json!({})),
    })
}

fn age(host: &StubHost) {
    exec(host, "UPDATE monitored SET refreshed_at = 0");
}

fn followed_with(kind: RequestKind, tmdb_id: u64, body: &MonitorBody) -> StubHost {
    let host = host();
    let _tmdb = tmdb();
    monitor(&host, kind, tmdb_id, body, None).unwrap();
    age(&host);
    host
}

fn followed(kind: RequestKind, tmdb_id: u64) -> StubHost {
    followed_with(kind, tmdb_id, &MonitorBody::default())
}

fn switch_off(host: &StubHost, off: EpisodeMonitoringBody) {
    let _tmdb = tmdb();
    set_episodes(host, SHOW, &off).unwrap();
    age(host);
}

fn film_released(home: Option<&str>) -> FakeTmdb {
    let film = in_cinemas(home);
    FakeTmdb::start(move |path| match path {
        "/movie/604" => (200, film.clone()),
        _ => (404, json!({})),
    })
}

fn woke_the_search(host: &StubHost) -> bool {
    host.jobs()
        .iter()
        .any(|(key, _)| *key == "acquisition.search")
}

#[test]
fn an_episode_announced_since_joins_and_wakes_the_search() {
    let host = followed(RequestKind::Show, SHOW);
    let _later = later_tmdb(&[1, 2]);

    let refreshed = refresh_pass(&host).unwrap();

    assert_eq!(refreshed, 1);
    assert!(held(&host).contains(&(Some(1), Some(3))));
    assert!(woke_the_search(&host));
}

#[test]
fn a_pass_over_the_requests_counts_the_titles_monitored_without_one_too() {
    let host = followed(RequestKind::Show, SHOW);
    let _tmdb = tmdb();
    asked_for(&host, 1, 1);

    assert_eq!(crate::lifecycle::refresh_pass(&host).unwrap(), 2);
}

#[test]
fn an_episode_switched_off_stays_off() {
    let host = followed(RequestKind::Show, SHOW);
    let second = EpisodeRef {
        season: 1,
        episode: 2,
    };
    switch_off(
        &host,
        EpisodeMonitoringBody {
            episodes: vec![EpisodeSwitch {
                episode: second,
                monitored: false,
            }],
            ..EpisodeMonitoringBody::default()
        },
    );
    let _later = later_tmdb(&[1, 2]);

    refresh_pass(&host).unwrap();

    assert!(!held(&host).contains(&(Some(1), Some(2))));
}

#[test]
fn an_episode_announced_before_another_is_switched_off_still_joins() {
    let host = followed(RequestKind::Show, SHOW);
    let _later = later_tmdb(&[1, 2]);
    set_episodes(&host, SHOW, &switches(&[], &[(1, 2, false)])).unwrap();

    refresh_pass(&host).unwrap();

    let first_season: Vec<_> = held(&host)
        .into_iter()
        .filter(|unit| unit.0 == Some(1))
        .collect();
    assert_eq!(first_season, [(Some(1), Some(1)), (Some(1), Some(3))]);
}

#[test]
fn a_new_season_joins_a_show_that_takes_new_seasons() {
    let host = followed(RequestKind::Show, SHOW);
    let _later = later_tmdb(&[1, 2, 3]);

    refresh_pass(&host).unwrap();

    assert!(held(&host).contains(&(Some(3), Some(1))));
    assert_eq!(
        monitored(&host, RequestKind::Show, SHOW).unwrap().seasons,
        [1, 2, 3]
    );
}

#[test]
fn a_new_season_stays_out_of_a_show_that_does_not() {
    let host = followed_with(
        RequestKind::Show,
        SHOW,
        &with_preset(MonitorPreset::FirstSeason),
    );
    let _later = later_tmdb(&[1, 2, 3]);

    refresh_pass(&host).unwrap();

    assert!(held(&host).iter().all(|(s, _)| *s == Some(1)));
}

#[test]
fn a_film_whose_home_release_appears_is_searched_from_it() {
    let host = followed(RequestKind::Movie, CINEMA_MOVIE);
    let _later = film_released(Some("2026-04-10"));

    refresh_pass(&host).unwrap();

    assert_eq!(air_date(&host, CINEMA_MOVIE).as_deref(), Some("2026-04-10"));
}

#[test]
fn a_title_tmdb_cannot_read_is_skipped() {
    let host = followed(RequestKind::Show, SHOW);
    let _gone = FakeTmdb::start(|_| (404, json!({})));

    let refreshed = refresh_pass(&host).unwrap();

    assert_eq!(refreshed, 0);
}

#[test]
fn an_undated_episode_gets_its_date_and_wakes_the_search() {
    let host = followed(RequestKind::Show, SHOW);
    exec(&host, "UPDATE wanted SET air_date = NULL");
    let _later = later_tmdb(&[1, 2]);

    refresh_pass(&host).unwrap();

    let conn = host.db().get().unwrap();
    let rows = db::wanted_for_title(&conn, RequestKind::Show, SHOW).unwrap();
    assert!(rows.iter().all(|r| r.air_date.is_some()));
    assert!(woke_the_search(&host));
}

fn show_listing(last: serde_json::Value) -> FakeTmdb {
    FakeTmdb::start(move |path| match path {
        "/tv/77" => (
            200,
            json!({ "name": "Show", "status": "Returning Series", "seasons": [{ "season_number": 1 }] }),
        ),
        "/tv/77/season/1" => (
            200,
            json!({ "episodes": [episode(1, "2020-01-01"), episode(2, "2020-01-08"), last] }),
        ),
        _ => (404, json!({})),
    })
}

#[test]
fn an_episode_announced_for_later_or_with_no_date_joins_without_waking_the_search() {
    for last in [episode(3, "2999-01-01"), json!({ "episode_number": 3 })] {
        let host = followed_with(
            RequestKind::Show,
            SHOW,
            &with_preset(MonitorPreset::FirstSeason),
        );
        let _later = show_listing(last);

        refresh_pass(&host).unwrap();

        assert!(held(&host).contains(&(Some(1), Some(3))));
        assert!(!woke_the_search(&host));
    }
}

#[test]
fn an_episode_or_a_home_release_dated_today_wakes_the_search() {
    let show = followed(RequestKind::Show, SHOW);
    let film = followed(RequestKind::Movie, CINEMA_MOVIE);
    let today = today_ymd();

    let listing = show_listing(episode(3, &today));
    refresh_pass(&show).unwrap();
    drop(listing);
    let _released = film_released(Some(&today));
    refresh_pass(&film).unwrap();

    assert!(woke_the_search(&show));
    assert!(woke_the_search(&film));
}

#[test]
fn a_film_whose_home_release_is_past_wakes_the_search_and_one_still_to_come_does_not() {
    for (home, wakes) in [("2026-04-10", true), ("2999-01-01", false)] {
        let host = followed(RequestKind::Movie, CINEMA_MOVIE);
        let _later = film_released(Some(home));

        refresh_pass(&host).unwrap();

        assert_eq!(air_date(&host, CINEMA_MOVIE).as_deref(), Some(home));
        assert_eq!(woke_the_search(&host), wakes, "{home}");
    }
}

#[test]
fn the_last_season_switched_off_does_not_come_back_as_a_new_one() {
    let host = followed(RequestKind::Show, SHOW);
    switch_off(
        &host,
        EpisodeMonitoringBody {
            seasons: vec![SeasonSwitch {
                season: 2,
                monitored: false,
            }],
            ..EpisodeMonitoringBody::default()
        },
    );
    let _later = later_tmdb(&[1, 2]);

    refresh_pass(&host).unwrap();

    let title = monitored(&host, RequestKind::Show, SHOW).unwrap();
    assert!(title.monitor_new_seasons);
    assert_eq!(title.seasons, [1]);
    assert!(held(&host).iter().all(|(season, _)| *season == Some(1)));
}
