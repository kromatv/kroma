use super::*;

fn switches(seasons: &[(u32, bool)], episodes: &[(u32, u32, bool)]) -> EpisodeMonitoringBody {
    EpisodeMonitoringBody {
        seasons: seasons
            .iter()
            .map(|&(season, monitored)| SeasonSwitch { season, monitored })
            .collect(),
        episodes: episodes
            .iter()
            .map(|&(season, episode, monitored)| EpisodeSwitch {
                episode: EpisodeRef { season, episode },
                monitored,
            })
            .collect(),
    }
}

fn show_monitoring(preset: MonitorPreset) -> (StubHost, FakeTmdb) {
    let (host, tmdb) = (host(), tmdb());
    monitor(&host, RequestKind::Show, SHOW, &with_preset(preset), None).unwrap();
    (host, tmdb)
}

#[test]
fn a_season_switched_on_takes_every_episode_and_the_ones_to_come() {
    let (host, _tmdb) = show_monitoring(MonitorPreset::None);

    let title = set_episodes(&host, SHOW, &switches(&[(2, true)], &[])).unwrap();

    assert_eq!(title.seasons, [2]);
    assert_eq!(title.known_episodes.get(&2), Some(&2));
    assert_eq!(held(&host), [(Some(2), Some(1)), (Some(2), Some(2))]);
}

#[test]
fn one_episode_switched_off_leaves_the_rest_of_its_season_monitored() {
    let (host, _tmdb) = show_monitoring(MonitorPreset::All);

    let title = set_episodes(&host, SHOW, &switches(&[], &[(1, 2, false)])).unwrap();

    assert_eq!(title.seasons, [1, 2]);
    assert_eq!(
        held(&host),
        [(Some(1), Some(1)), (Some(2), Some(1)), (Some(2), Some(2))]
    );
}

#[test]
fn seasons_and_episodes_switch_together() {
    let (host, _tmdb) = show_monitoring(MonitorPreset::FirstSeason);

    let title = set_episodes(&host, SHOW, &switches(&[(1, false)], &[(2, 2, true)])).unwrap();

    assert!(title.seasons.is_empty());
    assert_eq!(held(&host), [(Some(2), Some(2))]);
}

#[test]
fn a_season_switched_twice_follows_its_last_switch() {
    let (host, _tmdb) = show_monitoring(MonitorPreset::None);

    let on = set_episodes(&host, SHOW, &switches(&[(1, false), (1, true)], &[])).unwrap();
    let off = set_episodes(&host, SHOW, &switches(&[(1, true), (1, false)], &[])).unwrap();

    assert_eq!(on.seasons, [1]);
    assert!(off.seasons.is_empty());
}

#[test]
fn an_episode_switched_on_that_is_on_disk_is_available() {
    let (host, _tmdb) = show_monitoring(MonitorPreset::None);
    seed_show_on_disk(&host, &[(1, 1)]);

    set_episodes(&host, SHOW, &switches(&[], &[(1, 1, true)])).unwrap();

    assert_eq!(
        units(&host, RequestKind::Show, SHOW),
        [(Some(1), Some(1), wanted("available"))]
    );
}
