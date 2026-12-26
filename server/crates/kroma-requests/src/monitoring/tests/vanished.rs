use super::reconcile::grace_over;
use super::*;

const LOST_SHOW: u64 = SHOW + 1;

fn episode(tmdb_id: u64, episode: u32) -> db::WantedRow {
    db::WantedRow {
        id: db::unit_id("episode", tmdb_id, Some(1), Some(episode)),
        kind: "episode".into(),
        tmdb_id,
        title: "Show".into(),
        season: Some(1),
        episode: Some(episode),
        air_date: Some("2020-01-01".into()),
        status: "available".into(),
        ..db::WantedRow::default()
    }
}

fn show_seen_available(host: &StubHost, tmdb_id: u64, episodes: u32) {
    let rows: Vec<db::WantedRow> = (1..=episodes).map(|n| episode(tmdb_id, n)).collect();
    db::insert_wanted(host.db(), &rows, 0).unwrap();
    exec(
        host,
        &format!(
            "INSERT INTO monitored (kind,tmdb_id,title,added_at,updated_at) VALUES ('show',{tmdb_id},'Show',0,0)"
        ),
    );
    grace_over(host);
}

fn first_episodes(count: u32) -> Vec<(u32, u32)> {
    (1..=count).map(|n| (1, n)).collect()
}

#[test]
fn many_files_vanishing_at_once_are_held_back() {
    let host = host();
    seed_show_on_disk(&host, &[]);
    show_seen_available(&host, SHOW, 21);

    let summary = reconcile_pass(&host).unwrap();

    assert_eq!((summary.held_back, summary.missing_again), (21, 0));
}

#[test]
fn most_of_a_small_library_vanishing_at_once_is_held_back() {
    let host = host();
    seed_show_on_disk(&host, &first_episodes(10));
    show_seen_available(&host, SHOW, 31);

    let summary = reconcile_pass(&host).unwrap();

    assert_eq!((summary.held_back, summary.missing_again), (21, 0));
}

#[test]
fn as_many_files_as_an_admin_deletes_are_missing_again() {
    let host = host();
    seed_show_on_disk(&host, &[]);
    show_seen_available(&host, SHOW, 20);

    let summary = reconcile_pass(&host).unwrap();

    assert_eq!((summary.held_back, summary.missing_again), (0, 20));
}

#[test]
fn a_tenth_of_what_a_large_library_holds_may_vanish_at_once() {
    let host = host();
    seed_show_on_disk(&host, &first_episodes(210));
    show_seen_available(&host, SHOW, 231);

    let summary = reconcile_pass(&host).unwrap();

    assert_eq!((summary.held_back, summary.missing_again), (0, 21));
}

#[test]
fn a_show_the_catalogue_lost_still_counts_in_what_the_library_holds() {
    let host = host();
    seed_show_on_disk(&host, &[]);
    show_seen_available(&host, LOST_SHOW, 210);
    show_seen_available(&host, SHOW, 21);

    let summary = reconcile_pass(&host).unwrap();

    assert_eq!((summary.held_back, summary.missing_again), (0, 21));
}

#[test]
fn one_title_losing_every_file_at_once_is_held_back_too() {
    let host = host();
    seed_show_on_disk(&host, &[]);
    show_seen_available(&host, SHOW, 25);

    crate::monitoring::reconcile::reconcile_title(&host, RequestKind::Show, SHOW).unwrap();

    assert!(units(&host, RequestKind::Show, SHOW)
        .iter()
        .all(|(_, _, status)| status == "available"));
}
