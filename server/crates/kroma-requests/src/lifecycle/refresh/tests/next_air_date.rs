use super::*;

fn film_released_on(date: &str) -> FakeTmdb {
    let date = date.to_string();
    FakeTmdb::start(move |_| {
        let mut film = movie_detail("Dune: Part Three", &date);
        film["release_dates"] = json!({
            "results": [{
                "iso_3166_1": "US",
                "release_dates": [{ "type": 4, "release_date": format!("{date}T00:00:00.000Z") }],
            }]
        });
        (200, film)
    })
}

fn approved_film(host: &TestHost, row_status: &str) {
    film_req(host, "r-1", RequestStatus::Approved);
    let undated = wanted("w1", "r-1", None, None, None, row_status);
    db::insert_wanted(host.db(), &[undated], now_ms()).unwrap();
}

fn next_air_date(host: &TestHost, id: &str) -> Option<String> {
    let conn = host.db().get().unwrap();
    db::get_request(&conn, id).unwrap().unwrap().next_air_date
}

#[test]
fn a_film_that_turns_out_to_be_released_is_searched_at_once_and_has_no_upcoming_date() {
    let host = test_host();
    let _tmdb = film_released_on("2020-05-01");
    approved_film(&host, "wanted");

    refresh_pass(&host).unwrap();

    assert_eq!(host.jobs(), [("acquisition.search", "episode-aired")]);
    assert_eq!(next_air_date(&host, "r-1"), None);
}

#[test]
fn a_film_released_today_is_searched_today() {
    let host = test_host();
    let _tmdb = film_released_on(&today_ymd());
    approved_film(&host, "wanted");

    refresh_pass(&host).unwrap();

    assert_eq!(host.jobs(), [("acquisition.search", "episode-aired")]);
}

#[test]
fn a_film_still_to_come_shows_its_date_and_is_not_searched() {
    let host = test_host();
    let _tmdb = film_released_on("2999-05-01");
    approved_film(&host, "wanted");

    refresh_pass(&host).unwrap();

    assert!(host.jobs().is_empty());
    assert_eq!(next_air_date(&host, "r-1").as_deref(), Some("2999-05-01"));
}

#[test]
fn a_released_film_already_being_downloaded_is_not_searched_again() {
    let host = test_host();
    let _tmdb = film_released_on("2020-05-01");
    approved_film(&host, "grabbed");

    refresh_pass(&host).unwrap();

    assert!(host.jobs().is_empty());
}

#[test]
fn a_show_shows_the_date_of_its_next_episode() {
    let host = test_host();
    let _tmdb = FakeTmdb::start(|path| match path {
        "/tv/1396" => {
            let mut show = show_detail("Breaking Bad", &[1]);
            show["next_episode_to_air"] =
                json!({ "air_date": "2999-01-08", "season_number": 1, "episode_number": 2 });
            (200, show)
        }
        _ => (200, json!({ "episodes": [] })),
    });
    show_req(&host, "r-show", RequestStatus::Approved);

    refresh_pass(&host).unwrap();

    assert_eq!(
        next_air_date(&host, "r-show").as_deref(),
        Some("2999-01-08")
    );
}

#[test]
fn a_film_tmdb_has_no_date_for_gets_its_airing_signals_and_nothing_else() {
    let host = test_host();
    let _tmdb = FakeTmdb::start(|_| {
        let mut d = movie_detail("Untitled Villeneuve Project", "");
        d["release_date"] = json!("");
        d["status"] = json!("In Production");
        (200, d)
    });
    film_req(&host, "r-1", RequestStatus::Approved);
    let undated = wanted("w1", "r-1", None, None, None, "wanted");
    db::insert_wanted(host.db(), std::slice::from_ref(&undated), now_ms()).unwrap();

    assert_eq!(refresh_pass(&host).unwrap(), 1);

    let conn = host.db().get().unwrap();
    assert!(db::wanted_for_request(&conn, "r-1").unwrap()[0]
        .air_date
        .is_none());
    assert_eq!(
        db::get_request(&conn, "r-1")
            .unwrap()
            .unwrap()
            .air_status
            .as_deref(),
        Some("In Production")
    );
}
