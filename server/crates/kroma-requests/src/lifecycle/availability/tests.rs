use super::*;
use crate::lifecycle::test_fixtures::{wanted, wr};
use crate::lifecycle::test_support::{
    claim, film_req, insert_req, insert_req_by, seed_movie_item, seed_show, show_req,
    status_of_req, test_host,
};
use crate::model::{LibraryScope, RequestKind};

fn aired_pair(first: &str, second: &str) -> [db::WantedRow; 2] {
    [
        wanted("w1", "r1", Some(1), Some(1), Some("2020-01-01"), first),
        wanted("w2", "r1", Some(1), Some(2), Some("2020-01-02"), second),
    ]
}

#[test]
fn a_tally_counts_what_aired_and_what_is_newly_on_disk() {
    let today = "2026-07-18";
    let wanted = vec![
        wr(1, 1, None, "wanted"), // aired (null date), present -> newly available
        wr(1, 2, Some("2030-01-01"), "wanted"), // future -> not aired, ignored
        wr(1, 3, Some("2020-01-01"), "available"), // aired + present, already available
        wr(1, 4, None, "wanted"), // aired but not present
    ];
    let present: HashSet<(u32, u32)> = [(1, 1), (1, 3)].into_iter().collect();

    let tally = Tally::of(&wanted, &present, today);

    assert_eq!((tally.aired, tally.held), (3, 2));
    assert_eq!(tally.newly_available, ["s1e1"]);
}

#[test]
fn an_episode_airing_today_counts_as_aired() {
    let today = "2026-07-18";
    let wanted = [wr(1, 1, Some(today), "wanted")];

    let tally = Tally::of(&wanted, &HashSet::from([(1, 1)]), today);

    assert_eq!(tally.aired, 1);
    assert_eq!(tally.newly_available, ["s1e1"]);
}

#[test]
fn a_tally_skips_a_row_that_names_no_episode() {
    let mut movie_row = wr(1, 1, None, "wanted");
    movie_row.season = None;
    movie_row.episode = None;
    let present: HashSet<(u32, u32)> = HashSet::new();

    let tally = Tally::of(&[movie_row], &present, "2026-07-18");

    assert_eq!((tally.aired, tally.held), (0, 0));
    assert!(tally.newly_available.is_empty());
}

#[test]
fn match_one_movie_flips_wanted_and_request_to_available() {
    let host = test_host();
    seed_movie_item(&host, "m1", 603);
    film_req(&host, "r1", RequestStatus::Approved);
    claim(&host, &[wanted("w1", "r1", None, None, None, "wanted")]);

    let status = match_one(&host, "r1").unwrap();
    assert_eq!(status, Some(RequestStatus::Available));
    assert_eq!(status_of_req(&host, "r1"), RequestStatus::Available);
    let conn = host.db().get().unwrap();
    assert_eq!(
        db::wanted_for_request(&conn, "r1").unwrap()[0].status,
        "available"
    );
}

#[test]
fn a_film_whose_file_is_gone_leaves_the_request_pending() {
    let host = test_host();
    seed_movie_item(&host, "m1", 603);
    host.db()
        .execute("UPDATE items SET absent_since = 1", [])
        .unwrap();
    film_req(&host, "r1", RequestStatus::Approved);

    let status = match_one(&host, "r1").unwrap();

    assert_eq!(status, None);
    assert_eq!(status_of_req(&host, "r1"), RequestStatus::Approved);
}

#[test]
fn a_film_held_only_in_a_library_hidden_from_the_requester_leaves_the_request_pending() {
    let host = test_host();
    seed_movie_item(&host, "m1", 603);
    insert_req_by(
        &host,
        "r1",
        RequestKind::Movie,
        603,
        RequestStatus::Pending,
        Some("u2"),
    );
    db::set_user_libraries(host.db(), "u2", &LibraryScope::Only(vec!["lib2".into()])).unwrap();

    let status = match_one(&host, "r1").unwrap();

    assert_eq!(status, None);
    assert_eq!(status_of_req(&host, "r1"), RequestStatus::Pending);
}

#[test]
fn a_film_in_a_library_the_requester_sees_satisfies_the_request() {
    let host = test_host();
    seed_movie_item(&host, "m1", 603);
    insert_req_by(
        &host,
        "r1",
        RequestKind::Movie,
        603,
        RequestStatus::Pending,
        Some("u2"),
    );
    db::set_user_libraries(host.db(), "u2", &LibraryScope::Only(vec!["lib1".into()])).unwrap();

    let status = match_one(&host, "r1").unwrap();

    assert_eq!(status, Some(RequestStatus::Available));
}

#[test]
fn a_show_held_only_in_a_library_hidden_from_the_requester_is_no_judgement() {
    let host = test_host();
    seed_show(&host, "s1", 1396, &[(1, 1)]);
    insert_req_by(
        &host,
        "r1",
        RequestKind::Show,
        1396,
        RequestStatus::Approved,
        Some("u2"),
    );
    db::set_user_libraries(host.db(), "u2", &LibraryScope::Only(vec!["lib2".into()])).unwrap();

    let status = match_one(&host, "r1").unwrap();

    assert_eq!(status, None);
    assert_eq!(status_of_req(&host, "r1"), RequestStatus::Approved);
}

#[test]
fn match_one_movie_absent_from_catalog_is_no_judgement() {
    let host = test_host();
    insert_req(
        &host,
        "r1",
        RequestKind::Movie,
        999,
        RequestStatus::Approved,
    );
    assert_eq!(match_one(&host, "r1").unwrap(), None);
    assert_eq!(status_of_req(&host, "r1"), RequestStatus::Approved);
}

#[test]
fn match_one_show_available_when_all_aired_episodes_present() {
    let host = test_host();
    seed_show(&host, "s1", 1396, &[(1, 1), (1, 2)]);
    show_req(&host, "r1", RequestStatus::Approved);
    claim(&host, &aired_pair("wanted", "wanted"));

    assert_eq!(
        match_one(&host, "r1").unwrap(),
        Some(RequestStatus::Available)
    );
    assert_eq!(status_of_req(&host, "r1"), RequestStatus::Available);
}

#[test]
fn match_one_show_partial_when_some_episodes_missing() {
    let host = test_host();
    seed_show(&host, "s1", 1396, &[(1, 1)]);
    show_req(&host, "r1", RequestStatus::Approved);
    claim(&host, &aired_pair("wanted", "wanted"));

    assert_eq!(
        match_one(&host, "r1").unwrap(),
        Some(RequestStatus::PartiallyAvailable)
    );
    assert_eq!(
        status_of_req(&host, "r1"),
        RequestStatus::PartiallyAvailable
    );
}

#[test]
fn match_one_show_pending_without_ledger_is_no_judgement() {
    let host = test_host();
    seed_show(&host, "s1", 1396, &[(1, 1)]);
    show_req(&host, "r1", RequestStatus::Pending);
    assert_eq!(match_one(&host, "r1").unwrap(), None);
}

#[test]
fn availability_pass_checks_nonterminal_and_counts_changes() {
    let host = test_host();
    seed_movie_item(&host, "m1", 603);
    film_req(&host, "r1", RequestStatus::Approved);
    claim(&host, &[wanted("w1", "r1", None, None, None, "wanted")]);
    show_req(&host, "r2", RequestStatus::Approved);
    insert_req(&host, "r3", RequestKind::Movie, 700, RequestStatus::Denied);

    let summary = availability_pass(&host).unwrap();
    let again = availability_pass(&host).unwrap();

    assert_eq!(summary.checked, 2, "denied request excluded from the pass");
    assert_eq!(summary.changed, 1, "only the movie flipped");
    assert_eq!(again.changed, 0, "what flipped once does not flip twice");
    assert_eq!(status_of_req(&host, "r1"), RequestStatus::Available);
}

#[test]
fn match_one_unknown_request_is_none() {
    let host = test_host();
    assert_eq!(match_one(&host, "ghost").unwrap(), None);
}

#[test]
fn match_show_never_regresses_a_fully_available_request() {
    let host = test_host();
    seed_show(&host, "s1", 1396, &[(1, 1)]);
    show_req(&host, "r1", RequestStatus::Available);
    claim(&host, &aired_pair("available", "available"));
    assert_eq!(
        match_one(&host, "r1").unwrap(),
        Some(RequestStatus::Available)
    );
    assert_eq!(status_of_req(&host, "r1"), RequestStatus::Available);
}

#[test]
fn match_show_no_verdict_when_aired_but_none_present() {
    let host = test_host();
    seed_show(&host, "s1", 1396, &[]);
    show_req(&host, "r1", RequestStatus::Approved);
    claim(&host, &aired_pair("wanted", "wanted"));
    assert_eq!(match_one(&host, "r1").unwrap(), None);
    assert_eq!(status_of_req(&host, "r1"), RequestStatus::Approved);
}

#[test]
fn a_film_already_marked_available_is_matched_again_without_a_second_announcement() {
    let host = test_host();
    seed_movie_item(&host, "m1", 603);
    film_req(&host, "r1", RequestStatus::Available);
    claim(&host, &[wanted("w1", "r1", None, None, None, "wanted")]);

    assert_eq!(
        match_one(&host, "r1").unwrap(),
        Some(RequestStatus::Available)
    );
    assert!(host.notifications().is_empty());
    let conn = host.db().get().unwrap();
    assert_eq!(
        db::wanted_for_request(&conn, "r1").unwrap()[0].status,
        "available"
    );
}

#[test]
fn a_show_that_is_still_exactly_as_partial_as_before_announces_nothing_new() {
    let host = test_host();
    seed_show(&host, "s1", 1396, &[(1, 1)]);
    show_req(&host, "r1", RequestStatus::PartiallyAvailable);
    claim(&host, &aired_pair("available", "wanted"));

    assert_eq!(
        match_one(&host, "r1").unwrap(),
        Some(RequestStatus::PartiallyAvailable)
    );
    assert!(host.notifications().is_empty());
}
