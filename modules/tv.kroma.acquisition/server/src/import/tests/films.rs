use serde_json::json;

use super::stage::{Stage, film, landed, library};
use crate::points::torrents::DownloadRow;

const RELEASE: &str = "The.Matrix.1999.1080p.BluRay.x264-GRP";
const VIDEO: &str =
    "downloads/The.Matrix.1999.1080p.BluRay.x264-GRP/The.Matrix.1999.1080p.BluRay.x264-GRP.mkv";
const FILED: &str = "The Matrix (1999)/The Matrix (1999) Bluray-1080p.mkv";
const OLD: &str = "The Matrix (1999)/The Matrix (1999) DVD-480p.mkv";

fn stage(tag: &str) -> Stage {
    let stage = Stage::new(tag);
    stage.holds(VIDEO);
    stage
}

fn upgrade(stage: &Stage) -> DownloadRow {
    DownloadRow {
        upgrade: true,
        ..film(stage, RELEASE)
    }
}

fn in_films(file: &str) -> String {
    format!("films/{file}")
}

#[test]
fn a_new_film_lands_under_its_title_and_the_download_keeps_its_copy() {
    let stage = stage("film-new");

    let paths = stage.import(&film(&stage, RELEASE)).unwrap();

    assert_eq!(
        paths,
        [stage.path("films").join(FILED).display().to_string()]
    );
    assert_eq!(stage.files("films"), landed(&[(FILED, VIDEO)]));
    assert!(stage.path(VIDEO).exists());
}

#[test]
fn the_largest_video_of_a_film_is_the_one_that_lands() {
    let stage = stage("film-largest");
    stage.holds(&format!("downloads/{RELEASE}/extra.mkv"));

    stage.import(&film(&stage, RELEASE)).unwrap();

    assert_eq!(stage.files("films"), landed(&[(FILED, VIDEO)]));
}

#[test]
fn the_subtitles_beside_a_film_land_under_its_new_name() {
    let stage = stage("film-subtitles");
    let subtitle = VIDEO.replace(".mkv", ".fr.srt");
    stage.holds(&subtitle);

    let paths = stage.import(&film(&stage, RELEASE)).unwrap();

    assert_eq!(paths.len(), 1);
    assert_eq!(
        stage.files("films"),
        landed(&[
            (&FILED.replace(".mkv", ".fr.srt"), &subtitle),
            (FILED, VIDEO)
        ])
    );
}

#[test]
fn a_film_already_on_disk_under_that_name_is_left_as_it_is() {
    let stage = stage("film-held");
    stage.holds_film(&in_films(FILED));

    let paths = stage.import(&film(&stage, RELEASE)).unwrap();

    assert_eq!(
        paths,
        [stage.path("films").join(FILED).display().to_string()]
    );
    assert_eq!(stage.files("films"), landed(&[(FILED, &in_films(FILED))]));
}

#[test]
fn a_plain_import_leaves_the_other_file_of_the_film() {
    let stage = stage("film-plain");
    stage.holds_film(&in_films(OLD));

    stage.import(&film(&stage, RELEASE)).unwrap();

    assert_eq!(
        stage.files("films"),
        landed(&[(FILED, VIDEO), (OLD, &in_films(OLD))])
    );
}

#[test]
fn an_upgrade_deletes_the_file_it_improves_with_its_subtitles() {
    let stage = stage("film-upgrade");
    stage
        .holds_film(&in_films(OLD))
        .holds(&in_films(&OLD.replace(".mkv", ".fr.srt")));

    stage.import(&upgrade(&stage)).unwrap();

    assert_eq!(stage.files("films"), landed(&[(FILED, VIDEO)]));
}

#[test]
fn an_upgrade_moves_the_file_it_improves_to_the_recycle_bin_when_one_is_set() {
    let stage = stage("film-recycle").with_recycle_bin();
    stage.holds_film(&in_films(OLD));

    stage.import(&upgrade(&stage)).unwrap();

    let bin = stage.files("bin");
    assert_eq!(stage.files("films"), landed(&[(FILED, VIDEO)]));
    assert_eq!(bin.len(), 1);
    assert_eq!(bin[0].1, in_films(OLD));
}

#[test]
fn an_upgrade_that_renders_to_the_same_name_takes_the_place_of_the_old_file() {
    let stage = stage("film-same-name").with_recycle_bin();
    stage.holds_film(&in_films(FILED));

    let paths = stage.import(&upgrade(&stage)).unwrap();

    let bin = stage.files("bin");
    assert_eq!(
        paths,
        [stage.path("films").join(FILED).display().to_string()]
    );
    assert_eq!(stage.files("films"), landed(&[(FILED, VIDEO)]));
    assert_eq!(bin.len(), 1);
    assert_eq!(bin[0].1, in_films(FILED));
}

#[test]
fn an_upgrade_keeps_both_files_when_replacing_is_off() {
    let stage = stage("film-keep").with_setting("acqReplaceOnUpgrade", json!(false));
    stage.holds_film(&in_films(OLD));

    stage.import(&upgrade(&stage)).unwrap();

    assert_eq!(
        stage.files("films"),
        landed(&[(FILED, VIDEO), (OLD, &in_films(OLD))])
    );
}

#[test]
fn an_upgrade_that_replaces_nothing_is_numbered_when_its_name_is_taken() {
    let stage = stage("film-numbered").with_setting("acqReplaceOnUpgrade", json!(false));
    stage.holds_film(&in_films(FILED));
    let numbered = FILED.replace(".mkv", " (2).mkv");

    let paths = stage.import(&upgrade(&stage)).unwrap();

    assert_eq!(
        paths,
        [stage.path("films").join(&numbered).display().to_string()]
    );
    assert_eq!(
        stage.files("films"),
        landed(&[(&numbered, VIDEO), (FILED, &in_films(FILED))])
    );
}

#[test]
fn an_upgrade_grabbed_as_a_copy_beside_keeps_both_files() {
    let stage = stage("film-beside");
    stage.holds_film(&in_films(OLD));
    let row = upgrade(&stage);
    crate::rules::store::place_beside(kroma::host::HostStorage::store(stage.host()), &row.id)
        .unwrap();

    stage.import(&row).unwrap();

    assert_eq!(
        stage.files("films"),
        landed(&[(FILED, VIDEO), (OLD, &in_films(OLD))])
    );
}

#[test]
fn an_upgrade_leaves_the_copy_of_the_film_another_library_holds() {
    let stage = stage("film-other-library");
    let kids = "kids/The Matrix.mkv";
    stage.run(
        "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('kids','Kids','movies','/k','t');
         UPDATE items SET library = 'kids' WHERE id = 'matrix';",
    );
    stage.holds_film(kids);

    stage.import(&upgrade(&stage)).unwrap();

    assert_eq!(stage.files("films"), landed(&[(FILED, VIDEO)]));
    assert_eq!(stage.files("kids"), landed(&[("The Matrix.mkv", kids)]));
}

#[test]
fn an_upgrade_still_lands_when_the_file_it_improves_has_left_the_disk() {
    let stage = stage("film-old-gone");
    stage.holds_film(&in_films(OLD));
    std::fs::remove_file(stage.path(&in_films(OLD))).unwrap();

    let paths = stage.import(&upgrade(&stage)).unwrap();

    assert_eq!(paths.len(), 1);
    assert_eq!(stage.files("films"), landed(&[(FILED, VIDEO)]));
}

#[test]
fn an_upgrade_lands_and_deletes_nothing_when_the_catalogue_cannot_say_what_it_replaces() {
    let stage = stage("film-no-catalogue");
    stage.holds_film(&in_films(OLD)).run("DROP TABLE files");

    stage.import(&upgrade(&stage)).unwrap();

    assert_eq!(
        stage.files("films"),
        landed(&[(FILED, VIDEO), (OLD, &in_films(OLD))])
    );
}

#[test]
fn an_upgrade_of_a_title_nobody_matched_replaces_nothing() {
    let stage = stage("film-unmatched");
    stage
        .holds_film(&in_films(OLD))
        .run("UPDATE metadata_core SET tmdb_id = 0");
    let row = DownloadRow {
        tmdb_id: 0,
        ..upgrade(&stage)
    };

    stage.import(&row).unwrap();

    assert_eq!(
        stage.files("films"),
        landed(&[(FILED, VIDEO), (OLD, &in_films(OLD))])
    );
}

#[test]
fn a_film_lands_in_the_library_the_settings_name() {
    let stage = stage("film-named-library").with_setting("acqMovieLibrary", json!("Kids"));
    let kids = library(&stage.path(""), "kids", "Kids", "movies");
    let films = library(&stage.path(""), "films", "Films", "movies");
    let stage = stage.with_libraries(vec![films, kids]);

    stage.import(&film(&stage, RELEASE)).unwrap();

    assert_eq!(stage.files("kids"), landed(&[(FILED, VIDEO)]));
}

#[test]
fn a_film_lands_in_the_first_library_when_none_holds_films() {
    let stage = stage("film-first-library");
    let first = library(&stage.path(""), "home", "Home", "videos");
    let series = library(&stage.path(""), "series", "Series", "shows");
    let stage = stage.with_libraries(vec![first, series]);

    stage.import(&film(&stage, RELEASE)).unwrap();

    assert_eq!(stage.files("home"), landed(&[(FILED, VIDEO)]));
}
