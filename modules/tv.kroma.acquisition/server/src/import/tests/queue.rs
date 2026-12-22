use std::sync::{Arc, Mutex};

use kroma::host::HostStorage;
use kroma::testing::{Fake, blocking};

use super::stage::{MATRIX, Stage, canonical, film};
use crate::import::{ImportSummary, import_pass};
use crate::points::torrents::DownloadRow;
use crate::points::torrents::db::{Point, method};

const RELEASE: &str = "The.Matrix.1999.1080p.BluRay.x264-GRP";
const FILED: &str = "films/The Matrix (1999)/The Matrix (1999) Bluray-1080p.mkv";

struct Passed {
    stage: Stage,
    summary: ImportSummary,
    said: Vec<String>,
}

fn torrents(completed: Vec<DownloadRow>) -> Fake<Point> {
    Fake::new()
        .answers::<method::Completed>(move |_| Ok(completed.clone()))
        .answers::<method::MarkImported>(|_| Ok(()))
        .answers::<method::SetStatus>(|_| Ok(true))
}

async fn pass(stage: Stage, completed: Vec<DownloadRow>) -> Passed {
    let stage = stage.served_by(torrents(completed)).await;
    blocking(move || {
        let said = Arc::new(Mutex::new(Vec::new()));
        let log = |line: String| said.lock().unwrap().push(line);
        let summary = import_pass(stage.host(), &log).unwrap();
        let said = said.lock().unwrap().clone();
        Passed {
            stage,
            summary,
            said,
        }
    })
    .await
}

fn removed(stage: &Stage) -> DownloadRow {
    DownloadRow {
        id: "d2".into(),
        ..film(stage, "Removed")
    }
}

#[tokio::test]
async fn a_pass_counts_what_landed_and_what_failed_and_asks_for_one_scan() {
    let stage = Stage::new("queue-mixed");
    stage.holds(&format!("downloads/{RELEASE}/{RELEASE}.mkv"));
    let rows = vec![removed(&stage), film(&stage, RELEASE)];

    let Passed {
        stage,
        summary,
        said,
    } = pass(stage, rows).await;

    assert_eq!((summary.imported, summary.files, summary.failed), (1, 1, 1));
    assert_eq!(
        stage.host().jobs(),
        [("library.scan", "acquisition-import")]
    );
    assert!(said[0].starts_with("import failed for \"Removed\": the downloaded files are gone"));
    assert_eq!(said[1], format!("imported \"{RELEASE}\" (1 files)"));
}

#[tokio::test]
async fn a_pass_that_lands_nothing_asks_for_no_scan() {
    let stage = Stage::new("queue-failed");
    let rows = vec![removed(&stage)];

    let Passed { stage, summary, .. } = pass(stage, rows).await;

    assert_eq!((summary.imported, summary.failed), (0, 1));
    assert!(stage.host().jobs().is_empty());
}

#[tokio::test]
async fn an_imported_file_is_remembered_with_its_title_and_its_release_name() {
    let stage = Stage::new("queue-remembered");
    stage.holds(&format!("downloads/{RELEASE}/{RELEASE}.mkv"));
    let rows = vec![film(&stage, RELEASE)];

    let Passed { stage, .. } = pass(stage, rows).await;

    let at = canonical(&stage.path(FILED));
    assert_eq!(title_of(&stage, &at), Some(MATRIX));
    assert_eq!(release_of(&stage, &at).as_deref(), Some(RELEASE));
}

#[tokio::test]
async fn an_imported_file_of_no_known_title_is_remembered_by_its_release_name_alone() {
    let stage = Stage::new("queue-untitled");
    stage.holds(&format!("downloads/{RELEASE}/{RELEASE}.mkv"));
    let rows = vec![DownloadRow {
        tmdb_id: 0,
        ..film(&stage, RELEASE)
    }];

    let Passed { stage, .. } = pass(stage, rows).await;

    let at = canonical(&stage.path(FILED));
    assert_eq!(title_of(&stage, &at), None);
    assert_eq!(release_of(&stage, &at).as_deref(), Some(RELEASE));
}

#[tokio::test]
async fn an_import_stands_when_what_it_should_remember_cannot_be_written() {
    let stage = Stage::new("queue-forgotten");
    stage.holds(&format!("downloads/{RELEASE}/{RELEASE}.mkv"));
    stage.run("DROP TABLE acq_file_tmdb");
    stage
        .host()
        .store()
        .get()
        .unwrap()
        .execute_batch("DROP TABLE file_releases")
        .unwrap();
    let rows = vec![film(&stage, RELEASE)];

    let Passed { stage, summary, .. } = pass(stage, rows).await;

    assert_eq!((summary.imported, summary.failed), (1, 0));
    assert!(stage.path(FILED).exists());
}

fn title_of(stage: &Stage, path: &str) -> Option<u64> {
    let conn = stage.host().db().get().unwrap();
    conn.query_row(
        "SELECT tmdb_id FROM acq_file_tmdb WHERE abs_path = ?1",
        [path],
        |row| row.get::<_, i64>(0),
    )
    .ok()
    .map(|id| id as u64)
}

fn release_of(stage: &Stage, path: &str) -> Option<String> {
    crate::rules::store::release_of(stage.host().store(), path).unwrap()
}
