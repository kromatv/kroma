use super::*;
use crate::model::TitleRef;

const FILM: TitleRef = TitleRef {
    kind: RequestKind::Movie,
    tmdb_id: MOVIE,
};
const SERIES: TitleRef = TitleRef {
    kind: RequestKind::Show,
    tmdb_id: SHOW,
};

fn first_of_season_one() -> EpisodeRef {
    EpisodeRef {
        season: 1,
        episode: 1,
    }
}

fn read_back(aside: &SetAside) -> SetAside {
    serde_json::from_str(&serde_json::to_string(aside).unwrap()).unwrap()
}

fn film_monitored_when_announced() -> (StubHost, FakeTmdb) {
    let (host, tmdb) = (host(), tmdb());
    let body = MonitorBody {
        min_availability: Some(MinAvailability::Announced),
        ..MonitorBody::default()
    };
    monitor_movie(&host, &body);
    (host, tmdb)
}

fn close_request(host: &StubHost) {
    exec(host, "UPDATE requests SET status = 'available'");
}

#[test]
fn a_film_set_aside_is_not_wanted_any_more() {
    let (host, _tmdb) = film_monitored_when_announced();

    set_aside(&host, FILM, &[]).unwrap();

    assert_eq!(monitored(&host, RequestKind::Movie, MOVIE), None);
    assert!(units(&host, RequestKind::Movie, MOVIE).is_empty());
}

#[test]
fn a_film_taken_back_is_monitored_the_way_it_was() {
    let (host, _tmdb) = film_monitored_when_announced();
    let before = units(&host, RequestKind::Movie, MOVIE);

    let aside = set_aside(&host, FILM, &[]).unwrap();
    take_back(&host, &read_back(&aside)).unwrap();

    let film = monitored(&host, RequestKind::Movie, MOVIE).unwrap();
    assert_eq!(film.min_availability, MinAvailability::Announced);
    assert_eq!(units(&host, RequestKind::Movie, MOVIE), before);
}

#[test]
fn a_film_whose_account_is_gone_is_monitored_again_for_nobody() {
    let (host, _tmdb) = film_monitored_when_announced();
    exec(
        &host,
        "INSERT INTO users (id,email,username,password_hash,created_at) VALUES ('u1','a@b.c','ana','h','now')",
    );
    exec(&host, "UPDATE monitored SET added_by = 'u1'");
    let aside = set_aside(&host, FILM, &[]).unwrap();
    exec(&host, "DELETE FROM users");

    take_back(&host, &aside).unwrap();

    let film = monitored(&host, RequestKind::Movie, MOVIE).unwrap();
    assert_eq!(film.added_by, None);
}

#[test]
fn a_film_monitored_again_in_the_meantime_keeps_that_choice() {
    let (host, _tmdb) = film_monitored_when_announced();
    let aside = set_aside(&host, FILM, &[]).unwrap();
    let body = MonitorBody {
        min_availability: Some(MinAvailability::Released),
        ..MonitorBody::default()
    };
    monitor_movie(&host, &body);

    take_back(&host, &aside).unwrap();

    let film = monitored(&host, RequestKind::Movie, MOVIE).unwrap();
    assert_eq!(film.min_availability, MinAvailability::Released);
}

#[test]
fn a_title_nobody_monitored_is_not_monitored_when_it_comes_back() {
    let host = host();

    for title in [FILM, SERIES] {
        let aside = set_aside(&host, title, &[first_of_season_one()]).unwrap();
        take_back(&host, &aside).unwrap();
    }

    assert_eq!(monitored(&host, RequestKind::Movie, MOVIE), None);
    assert_eq!(monitored(&host, RequestKind::Show, SHOW), None);
}

#[test]
fn an_episode_set_aside_leaves_the_rest_of_its_show_wanted() {
    let (host, _tmdb) = show_monitored(&with_preset(MonitorPreset::All));

    set_aside(&host, SERIES, &[first_of_season_one()]).unwrap();

    let show = monitored(&host, RequestKind::Show, SHOW).unwrap();
    assert_eq!(show.seasons, [1, 2]);
    assert_eq!(
        held(&host),
        [(Some(1), Some(2)), (Some(2), Some(1)), (Some(2), Some(2))]
    );
}

#[test]
fn an_episode_set_aside_before_it_was_known_does_not_join_as_a_new_one() {
    let (host, _tmdb) = show_monitored(&with_preset(MonitorPreset::None));
    let unheard_of = EpisodeRef {
        season: 9,
        episode: 4,
    };

    set_aside(&host, SERIES, &[unheard_of]).unwrap();

    let show = monitored(&host, RequestKind::Show, SHOW).unwrap();
    assert_eq!(show.known_episodes.get(&9), Some(&4));
}

#[test]
fn an_episode_taken_back_is_wanted_as_it_was() {
    let (host, _tmdb) = show_monitored(&with_preset(MonitorPreset::All));
    let before = units(&host, RequestKind::Show, SHOW);

    let aside = set_aside(&host, SERIES, &[first_of_season_one()]).unwrap();
    take_back(&host, &read_back(&aside)).unwrap();

    assert_eq!(units(&host, RequestKind::Show, SHOW), before);
}

#[test]
fn an_episode_of_a_show_nobody_monitors_any_more_is_not_wanted_when_it_comes_back() {
    let (host, _tmdb) = show_monitored(&with_preset(MonitorPreset::All));
    let aside = set_aside(&host, SERIES, &[first_of_season_one()]).unwrap();
    unmonitor(&host, RequestKind::Show, SHOW).unwrap();

    take_back(&host, &aside).unwrap();

    assert!(held(&host).is_empty());
}

#[test]
fn an_episode_an_open_request_asks_for_stays_wanted() {
    let (host, _tmdb) = show_monitored(&with_preset(MonitorPreset::None));
    asked_for(&host, 1, 1);

    set_aside(&host, SERIES, &[first_of_season_one()]).unwrap();

    assert_eq!(held(&host), [(Some(1), Some(1))]);
}

#[test]
fn an_episode_taken_back_answers_to_its_request_again_while_there_is_one() {
    let (host, _tmdb) = show_monitored(&with_preset(MonitorPreset::None));
    asked_for(&host, 1, 1);
    close_request(&host);
    let request_of = |host: &StubHost| {
        let conn = host.db().get().unwrap();
        db::wanted_for_title(&conn, RequestKind::Show, SHOW).unwrap()[0]
            .request_id
            .clone()
    };

    let first = set_aside(&host, SERIES, &[first_of_season_one()]).unwrap();
    take_back(&host, &first).unwrap();
    let with_its_request = request_of(&host);
    let second = set_aside(&host, SERIES, &[first_of_season_one()]).unwrap();
    exec(&host, "DELETE FROM requests");
    take_back(&host, &second).unwrap();

    assert_eq!(with_its_request.as_deref(), Some("r1"));
    assert_eq!(request_of(&host), None);
}
