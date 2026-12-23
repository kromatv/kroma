use super::*;

fn later_tmdb(seasons: &[u32]) -> FakeTmdb {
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

#[test]
fn an_episode_announced_since_joins_and_wakes_the_search() {
    let host = host();
    {
        let _tmdb = tmdb();
        monitor(
            &host,
            RequestKind::Show,
            SHOW,
            &MonitorBody::default(),
            None,
        )
        .unwrap();
    }
    age(&host);
    let _later = later_tmdb(&[1, 2]);

    let refreshed = refresh_pass(&host).unwrap();

    assert_eq!(refreshed, 1);
    assert!(held(&host).contains(&(Some(1), Some(3))));
    assert!(host
        .jobs()
        .iter()
        .any(|(key, _)| *key == "acquisition.search"));
}

#[test]
fn an_episode_switched_off_stays_off() {
    let host = host();
    {
        let _tmdb = tmdb();
        monitor(
            &host,
            RequestKind::Show,
            SHOW,
            &MonitorBody::default(),
            None,
        )
        .unwrap();
        let off = EpisodeMonitoringBody {
            episodes: vec![EpisodeSwitch {
                episode: EpisodeRef {
                    season: 1,
                    episode: 2,
                },
                monitored: false,
            }],
            ..EpisodeMonitoringBody::default()
        };
        set_episodes(&host, SHOW, &off).unwrap();
    }
    age(&host);
    let _later = later_tmdb(&[1, 2]);

    refresh_pass(&host).unwrap();

    assert!(!held(&host).contains(&(Some(1), Some(2))));
}

#[test]
fn a_new_season_joins_a_show_that_takes_new_seasons() {
    let host = host();
    {
        let _tmdb = tmdb();
        monitor(
            &host,
            RequestKind::Show,
            SHOW,
            &MonitorBody::default(),
            None,
        )
        .unwrap();
    }
    age(&host);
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
    let host = host();
    {
        let _tmdb = tmdb();
        monitor(
            &host,
            RequestKind::Show,
            SHOW,
            &with_preset(MonitorPreset::FirstSeason),
            None,
        )
        .unwrap();
    }
    age(&host);
    let _later = later_tmdb(&[1, 2, 3]);

    refresh_pass(&host).unwrap();

    assert!(held(&host).iter().all(|(s, _)| *s == Some(1)));
}

#[test]
fn a_film_whose_home_release_appears_is_searched_from_it() {
    let host = host();
    {
        let _tmdb = tmdb();
        monitor(
            &host,
            RequestKind::Movie,
            CINEMA_MOVIE,
            &MonitorBody::default(),
            None,
        )
        .unwrap();
    }
    age(&host);
    let _later = FakeTmdb::start(|path| match path {
        "/movie/604" => (200, in_cinemas(Some("2026-04-10"))),
        _ => (404, json!({})),
    });

    refresh_pass(&host).unwrap();

    assert_eq!(air_date(&host, CINEMA_MOVIE).as_deref(), Some("2026-04-10"));
}

#[test]
fn a_film_already_on_disk_is_not_read_again() {
    let host = host();
    {
        let _tmdb = tmdb();
        monitor(
            &host,
            RequestKind::Movie,
            CINEMA_MOVIE,
            &MonitorBody::default(),
            None,
        )
        .unwrap();
    }
    age(&host);
    exec(&host, "UPDATE wanted SET status = 'available'");
    let _later = FakeTmdb::start(|_| (500, json!({})));

    assert_eq!(refresh_pass(&host).unwrap(), 0);
}

#[test]
fn a_film_still_wanted_is_read_again() {
    let host = host();
    {
        let _tmdb = tmdb();
        monitor(
            &host,
            RequestKind::Movie,
            CINEMA_MOVIE,
            &MonitorBody::default(),
            None,
        )
        .unwrap();
    }
    age(&host);
    let _later = FakeTmdb::start(|path| match path {
        "/movie/604" => (200, in_cinemas(None)),
        _ => (404, json!({})),
    });

    assert_eq!(refresh_pass(&host).unwrap(), 1);
}

#[test]
fn a_season_counting_the_episodes_already_known_is_not_read_again() {
    let host = host();
    {
        let _tmdb = tmdb();
        monitor(
            &host,
            RequestKind::Show,
            SHOW,
            &MonitorBody::default(),
            None,
        )
        .unwrap();
    }
    age(&host);
    let known = monitored(&host, RequestKind::Show, SHOW)
        .unwrap()
        .known_episodes;
    let seasons: Vec<serde_json::Value> = known
        .iter()
        .map(|(season, last)| json!({ "season_number": season, "episode_count": last }))
        .collect();
    let reread = std::sync::Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let counted = reread.clone();
    let _later = FakeTmdb::start(move |path| {
        if path == "/tv/77" {
            return (
                200,
                json!({ "name": "Show", "status": "Returning Series", "seasons": seasons }),
            );
        }
        counted.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        (200, json!({ "episodes": [] }))
    });

    let refreshed = refresh_pass(&host).unwrap();

    assert_eq!(refreshed, 1);
    assert_eq!(reread.load(std::sync::atomic::Ordering::Relaxed), 0);
}

#[test]
fn a_title_refreshed_recently_is_left_alone() {
    let host = host();
    let _tmdb = tmdb();
    monitor(
        &host,
        RequestKind::Show,
        SHOW,
        &MonitorBody::default(),
        None,
    )
    .unwrap();

    assert_eq!(refresh_pass(&host).unwrap(), 0);
}

#[test]
fn an_ended_show_is_not_read_again() {
    let host = host();
    {
        let _tmdb = tmdb();
        monitor(
            &host,
            RequestKind::Show,
            SHOW,
            &MonitorBody::default(),
            None,
        )
        .unwrap();
    }
    exec(
        &host,
        "UPDATE monitored SET refreshed_at = 0, air_status = 'Ended'",
    );

    assert_eq!(refresh_pass(&host).unwrap(), 0);
}

#[test]
fn a_title_tmdb_cannot_read_is_skipped() {
    let host = host();
    {
        let _tmdb = tmdb();
        monitor(
            &host,
            RequestKind::Show,
            SHOW,
            &MonitorBody::default(),
            None,
        )
        .unwrap();
    }
    age(&host);
    let _gone = FakeTmdb::start(|_| (404, json!({})));

    let refreshed = refresh_pass(&host).unwrap();

    assert_eq!(refreshed, 0);
}

#[test]
fn an_undated_episode_gets_its_date_and_wakes_the_search() {
    let host = host();
    {
        let _tmdb = tmdb();
        monitor(
            &host,
            RequestKind::Show,
            SHOW,
            &MonitorBody::default(),
            None,
        )
        .unwrap();
    }
    exec(&host, "UPDATE wanted SET air_date = NULL");
    age(&host);
    let _later = later_tmdb(&[1, 2]);

    refresh_pass(&host).unwrap();

    let conn = host.db().get().unwrap();
    let rows = db::wanted_for_title(&conn, RequestKind::Show, SHOW).unwrap();
    assert!(rows.iter().all(|r| r.air_date.is_some()));
    assert!(host
        .jobs()
        .iter()
        .any(|(key, _)| *key == "acquisition.search"));
}

fn woke_the_search(host: &StubHost) -> bool {
    host.jobs()
        .iter()
        .any(|(key, _)| *key == "acquisition.search")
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
        let host = host();
        {
            let _tmdb = tmdb();
            monitor(
                &host,
                RequestKind::Show,
                SHOW,
                &with_preset(MonitorPreset::FirstSeason),
                None,
            )
            .unwrap();
        }
        age(&host);
        let _later = show_listing(last);

        refresh_pass(&host).unwrap();

        assert!(held(&host).contains(&(Some(1), Some(3))));
        assert!(!woke_the_search(&host));
    }
}

#[test]
fn a_film_whose_home_release_is_past_wakes_the_search_and_one_still_to_come_does_not() {
    for (home, wakes) in [("2026-04-10", true), ("2999-01-01", false)] {
        let host = host();
        {
            let _tmdb = tmdb();
            monitor(
                &host,
                RequestKind::Movie,
                CINEMA_MOVIE,
                &MonitorBody::default(),
                None,
            )
            .unwrap();
        }
        age(&host);
        let _later = FakeTmdb::start(move |path| match path {
            "/movie/604" => (200, in_cinemas(Some(home))),
            _ => (404, json!({})),
        });

        refresh_pass(&host).unwrap();

        assert_eq!(air_date(&host, CINEMA_MOVIE).as_deref(), Some(home));
        assert_eq!(woke_the_search(&host), wakes, "{home}");
    }
}

#[test]
fn the_last_season_switched_off_does_not_come_back_as_a_new_one() {
    let host = host();
    {
        let _tmdb = tmdb();
        monitor(
            &host,
            RequestKind::Show,
            SHOW,
            &MonitorBody::default(),
            None,
        )
        .unwrap();
        let off = EpisodeMonitoringBody {
            seasons: vec![SeasonSwitch {
                season: 2,
                monitored: false,
            }],
            ..EpisodeMonitoringBody::default()
        };
        set_episodes(&host, SHOW, &off).unwrap();
    }
    age(&host);
    let _later = later_tmdb(&[1, 2]);

    refresh_pass(&host).unwrap();

    let title = monitored(&host, RequestKind::Show, SHOW).unwrap();
    assert!(title.monitor_new_seasons);
    assert_eq!(title.seasons, [1]);
    assert!(held(&host).iter().all(|(season, _)| *season == Some(1)));
}
