use super::*;

fn monitored_show(host: &StubHost, on_disk: &[(u32, u32)]) -> FakeTmdb {
    let tmdb = tmdb();
    seed_show_on_disk(host, on_disk);
    monitor_show(host, &MonitorBody::default());
    tmdb
}

pub(super) fn grace_over(host: &StubHost) {
    exec(host, "UPDATE wanted SET vanished_at = 0");
}

fn status_of(host: &StubHost, season: u32, episode: u32) -> String {
    units(host, RequestKind::Show, SHOW)
        .into_iter()
        .find(|(s, e, _)| *s == Some(season) && *e == Some(episode))
        .unwrap()
        .2
}

#[test]
fn an_episode_that_lands_on_disk_becomes_available() {
    let host = host();
    let _tmdb = monitored_show(&host, &[]);
    seed_show_on_disk(&host, &[(1, 2)]);

    let summary = reconcile_pass(&host).unwrap();

    assert_eq!(status_of(&host, 1, 2), "available");
    assert_eq!(summary.available, 1);
}

#[test]
fn an_episode_whose_file_is_gone_is_missing_again_once_the_grace_is_over() {
    let host = host();
    let _tmdb = monitored_show(&host, &[(1, 1), (1, 2)]);
    exec(&host, "DELETE FROM items WHERE id = 'e12'");
    reconcile_pass(&host).unwrap();
    grace_over(&host);

    let summary = reconcile_pass(&host).unwrap();

    assert_eq!(status_of(&host, 1, 2), "wanted");
    assert_eq!(status_of(&host, 1, 1), "available");
    assert_eq!(summary.missing_again, 1);
}

#[test]
fn a_file_gone_moments_after_it_landed_is_left_alone() {
    let host = host();
    let _tmdb = monitored_show(&host, &[(1, 1), (1, 2)]);
    exec(&host, "DELETE FROM items WHERE id = 'e12'");

    reconcile_pass(&host).unwrap();

    assert_eq!(status_of(&host, 1, 2), "available");
}

#[test]
fn the_grace_runs_from_when_the_file_vanished_and_not_from_the_last_write() {
    let host = host();
    let _tmdb = monitored_show(&host, &[(1, 1)]);
    exec(&host, "UPDATE wanted SET updated_at = 0");
    exec(&host, "DELETE FROM items WHERE id = 'e11'");

    reconcile_pass(&host).unwrap();

    assert_eq!(status_of(&host, 1, 1), "available");
}

#[test]
fn a_file_that_comes_back_starts_the_grace_over() {
    let host = host();
    let _tmdb = monitored_show(&host, &[(1, 1)]);
    exec(&host, "DELETE FROM items WHERE id = 'e11'");
    reconcile_pass(&host).unwrap();
    grace_over(&host);
    seed_show_on_disk(&host, &[(1, 1)]);
    reconcile_pass(&host).unwrap();
    exec(&host, "DELETE FROM items WHERE id = 'e11'");

    reconcile_pass(&host).unwrap();

    assert_eq!(status_of(&host, 1, 1), "available");
}

#[test]
fn a_show_the_catalogue_lost_entirely_keeps_its_episodes() {
    let host = host();
    let _tmdb = monitored_show(&host, &[(1, 1)]);
    exec(&host, "DELETE FROM items");
    exec(&host, "DELETE FROM shows");
    grace_over(&host);

    reconcile_pass(&host).unwrap();

    assert_eq!(status_of(&host, 1, 1), "available");
}

#[test]
fn an_imported_film_is_on_disk_before_enrichment_matches_it() {
    let host = host();
    let _tmdb = tmdb();
    monitor_movie(&host, &MonitorBody::default());
    exec(
        &host,
        "INSERT OR IGNORE INTO libraries (id,name,kind,path,added_at) VALUES ('lib1','L','movies','/x','now')",
    );
    exec(
        &host,
        "INSERT INTO items (id,kind,title,container,library,added_at) VALUES ('m1','movie','The Matrix','mkv','lib1','now')",
    );
    exec(
        &host,
        "INSERT INTO files (id,item_id,abs_path,rel_path,container) VALUES ('f1','m1','/x/m.mkv','m.mkv','mkv')",
    );
    db::set_file_tmdb(host.db(), "/x/m.mkv", MOVIE).unwrap();

    reconcile_pass(&host).unwrap();

    assert_eq!(units(&host, RequestKind::Movie, MOVIE)[0].2, "available");
}

fn film_matched(host: &StubHost) {
    for sql in [
        "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib1','L','movies','/x','now')".to_string(),
        "INSERT INTO items (id,kind,title,container,library,added_at) VALUES ('m1','movie','The Matrix','mkv','lib1','now')".to_string(),
        format!("INSERT INTO metadata_core (subject_kind,subject_id,tmdb_id,updated_at) VALUES ('item','m1',{MOVIE},0)"),
    ] {
        exec(host, &sql);
    }
}

#[test]
fn a_film_the_library_matched_is_available_until_its_file_goes() {
    let host = host();
    let _tmdb = tmdb();
    monitor_movie(&host, &MonitorBody::default());
    film_matched(&host);

    reconcile_pass(&host).unwrap();
    let matched = units(&host, RequestKind::Movie, MOVIE)[0].2.clone();
    exec(&host, "UPDATE items SET absent_since = 1");
    reconcile_pass(&host).unwrap();
    grace_over(&host);
    let summary = reconcile_pass(&host).unwrap();

    assert_eq!(matched, "available");
    assert_eq!(units(&host, RequestKind::Movie, MOVIE)[0].2, "wanted");
    assert_eq!(summary.missing_again, 1);
}

#[test]
fn a_film_monitored_after_its_file_went_stays_wanted() {
    let host = host();
    let _tmdb = tmdb();
    film_matched(&host);
    exec(&host, "UPDATE items SET absent_since = 1");
    monitor_movie(&host, &MonitorBody::default());

    let summary = reconcile_pass(&host).unwrap();

    assert_eq!(units(&host, RequestKind::Movie, MOVIE)[0].2, "wanted");
    assert_eq!(summary.available, 0);
}
