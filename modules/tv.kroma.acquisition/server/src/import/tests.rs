use kroma::axum;
use std::sync::{Arc, Mutex};

use axum::Json;
use axum::extract::State;
use axum::routing::post;
use serde_json::{Value, json};

use kroma::host::testing::StubHost;

use crate::points::torrents;

use super::*;

type Moves = Arc<Mutex<Vec<(String, String, String)>>>;

fn season_row(id: &str, save_path: &Path) -> Value {
    json!({
        "id": id,
        "kind": "season",
        "title": "The Sopranos",
        "season": 1,
        "release_title": "The.Sopranos.S01.MULTi.VFF.1080p.Bluray.HDLight.AV1.10bit-RYO.FRENCH",
        "status": "completed",
        "save_path": save_path.to_string_lossy(),
    })
}

fn ledger(rows: Vec<Value>) -> axum::Router<Moves> {
    let completed = move || {
        let rows = rows.clone();
        async move { Json(Ok::<_, String>(rows)) }
    };
    let set_status = |State(moves): State<Moves>, Json(req): Json<Value>| async move {
        let text = |key: &str| req[key].as_str().unwrap_or_default().to_string();
        moves
            .lock()
            .unwrap()
            .push((text("id"), text("status"), text("error")));
        Json(Ok::<_, String>(true))
    };
    let mark_imported = |State(moves): State<Moves>, Json(req): Json<Value>| async move {
        let id = req["id"].as_str().unwrap_or_default().to_string();
        let paths = req["paths"].to_string();
        moves
            .lock()
            .unwrap()
            .push((id, "imported".to_string(), paths));
        Json(Ok::<_, String>(()))
    };
    let drop_data = |State(moves): State<Moves>, Json(req): Json<Value>| async move {
        let id = req["id"].as_str().unwrap_or_default().to_string();
        moves
            .lock()
            .unwrap()
            .push((id, "drop-data".to_string(), String::new()));
        Json(Ok::<_, String>(true))
    };
    axum::Router::new()
        .route("/_port/tv.kroma.torrents/grab/drop-data", post(drop_data))
        .route("/_port/tv.kroma.torrents/db/completed", post(completed))
        .route("/_port/tv.kroma.torrents/db/set-status", post(set_status))
        .route(
            "/_port/tv.kroma.torrents/db/mark-imported",
            post(mark_imported),
        )
}

fn ledger_host(base: &str, token: &str) -> StubHost {
    let host = StubHost::with_db("acq-import")
        .with_point(torrents::db::POINT, None, base, token)
        .with_point(torrents::grab::POINT, None, base, token);
    crate::rules::schema::install(host.store());
    host
}

#[tokio::test]
async fn a_placed_import_is_marked_on_the_ledger_with_its_files() {
    let moves = Moves::default();
    let resolve = kroma::testing::serve(ledger(Vec::new()), moves.clone()).await;
    let (base, token) = resolve().expect("the fake ledger is up");
    let host = ledger_host(&base, &token);
    let row: DownloadRow =
        serde_json::from_value(season_row("f1", Path::new("/downloads/f1"))).unwrap();
    let placed = vec!["/library/The Sopranos/Season 01/S01E01.mkv".to_string()];

    kroma::testing::blocking(move || settle_import(&host, &row, &placed)).await;

    let moves = moves.lock().unwrap();
    assert_eq!(
        (moves[0].0.as_str(), moves[0].1.as_str()),
        ("f1", "imported")
    );
    assert!(moves[0].2.contains("S01E01.mkv"), "{}", moves[0].2);
}

#[tokio::test]
async fn a_cleanup_is_owed_only_when_the_admin_asked_to_delete_after_import() {
    let moves = Moves::default();
    let resolve = kroma::testing::serve(ledger(Vec::new()), moves.clone()).await;
    let (base, token) = resolve().expect("the fake ledger is up");
    let keeping = ledger_host(&base, &token);
    let deleting = ledger_host(&base, &token).with_setting("acqDeleteAfterImport", json!(true));
    let row: DownloadRow =
        serde_json::from_value(season_row("f1", Path::new("/downloads/f1"))).unwrap();
    let heard = moves.clone();

    let (kept, deleted) = kroma::testing::blocking(move || {
        owe_cleanup(&keeping, &row)?;
        let kept = heard.lock().unwrap().clone();
        owe_cleanup(&deleting, &row)?;
        anyhow::Ok((kept, heard.lock().unwrap().clone()))
    })
    .await
    .unwrap();

    assert!(kept.is_empty(), "{kept:?}");
    assert_eq!(
        deleted,
        vec![("f1".to_string(), "drop-data".to_string(), String::new())]
    );
}

#[tokio::test]
async fn an_import_that_finds_another_still_running_leaves_the_queue_to_it() {
    let downloads = kroma::testing::temp_dir("import-overlap");
    let folder = downloads.path().join("f1");
    std::fs::create_dir_all(&folder).unwrap();
    let moves = Moves::default();
    let resolve =
        kroma::testing::serve(ledger(vec![season_row("f1", &folder)]), moves.clone())
            .await;
    let (base, token) = resolve().expect("the fake ledger is up");
    let host = ledger_host(&base, &token);
    let mut conn = crate::lease::import_lock(host.store()).unwrap();
    let earlier = crate::lease::claim_import(&mut conn).unwrap();
    let said = Arc::new(Mutex::new(Vec::new()));
    let log = {
        let said = Arc::clone(&said);
        move |line: String| said.lock().unwrap().push(line)
    };

    let summary = kroma::testing::blocking(move || import_pass(&host, &log))
        .await
        .unwrap();

    assert!(earlier.is_some());
    assert_eq!((summary.imported, summary.failed), (0, 0));
    assert!(moves.lock().unwrap().is_empty());
    assert!(said.lock().unwrap()[0].contains("still running"));
}

#[tokio::test]
async fn a_download_that_holds_no_video_fails_so_its_release_is_replaced() {
    let downloads = kroma::testing::temp_dir("import-exe");
    let folder = downloads.path().join("f1");
    std::fs::create_dir_all(&folder).unwrap();
    std::fs::write(folder.join("The.Sopranos.S01.exe"), "MZ").unwrap();
    let moves = Moves::default();
    let resolve =
        kroma::testing::serve(ledger(vec![season_row("f1", &folder)]), moves.clone())
            .await;
    let (base, token) = resolve().expect("the fake ledger is up");
    let host = ledger_host(&base, &token);

    kroma::testing::blocking(move || import_pass(&host, &|_| {}))
        .await
        .unwrap();

    let moves = moves.lock().unwrap();
    assert_eq!((moves[0].0.as_str(), moves[0].1.as_str()), ("f1", "failed"));
    assert!(
        moves[0].2.contains("The.Sopranos.S01.exe"),
        "{}",
        moves[0].2
    );
}

#[tokio::test]
async fn a_download_whose_folder_is_gone_is_marked_removed_and_says_why() {
    let downloads = kroma::testing::temp_dir("import-gone");
    let empty = downloads.path().join("54ed71fbe0318163");
    std::fs::create_dir(&empty).unwrap();
    let rows = vec![
        season_row(
            "68165ad60353d090",
            &downloads.path().join("68165ad60353d090"),
        ),
        season_row("54ed71fbe0318163", &empty),
    ];
    let moves = Moves::default();
    let resolve = kroma::testing::serve(ledger(rows), moves.clone()).await;
    let (base, token) = resolve().expect("the fake ledger is up");
    let host = ledger_host(&base, &token);

    let summary = kroma::testing::blocking(move || import_pass(&host, &|_| {}))
        .await
        .unwrap();

    assert_eq!(summary.failed, 2);
    let moves = moves.lock().unwrap();
    let gone = &moves[0];
    assert_eq!(
        (gone.0.as_str(), gone.1.as_str()),
        ("68165ad60353d090", "removed")
    );
    assert!(
        gone.2.contains("the downloaded files are gone"),
        "{}",
        gone.2
    );
    let empty = &moves[1];
    assert_eq!(
        (empty.0.as_str(), empty.1.as_str()),
        ("54ed71fbe0318163", "completed")
    );
    assert!(empty.2.contains("no video file found"), "{}", empty.2);
}

fn episode_row(id: &str, save_path: &Path) -> Value {
    json!({
        "id": id,
        "kind": "episode",
        "title": "The Court",
        "season": 1,
        "release_title": "The.Court.S01E17-E19.1080p.WEB-DL.x264-GRP",
        "status": "completed",
        "save_path": save_path.to_string_lossy(),
    })
}

fn shows_in(folder: &Path) -> LibraryFolders {
    LibraryFolders {
        id: "shows".into(),
        kind: "shows".into(),
        name: "Shows".into(),
        folders: vec![folder.to_string_lossy().into_owned()],
    }
}

fn placement(files: &[&str]) -> String {
    let row: DownloadRow =
        serde_json::from_value(episode_row("f1", Path::new("/downloads/f1"))).unwrap();
    let videos: Vec<PathBuf> = files.iter().map(PathBuf::from).collect();
    placed_like(&row, &videos).to_string()
}

#[test]
fn an_episode_download_naming_several_episodes_is_placed_file_by_file() {
    let placed = placement(&["The.Court.S01E17.mkv", "The.Court.S01E18.mkv"]);

    assert_eq!(placed, "season");
}

#[test]
fn an_episode_download_whose_files_glue_the_episode_word_is_placed_file_by_file() {
    let placed = placement(&[
        "The Court (2026) S01 EP17 TRUE WEB-DL - 1080p - AVC.mkv",
        "The Court (2026) S01 EP18 TRUE WEB-DL - 1080p - AVC.mkv",
    ]);

    assert_eq!(placed, "season");
}

#[test]
fn an_episode_download_with_an_unnumbered_extra_is_placed_as_one_episode() {
    let placed = placement(&["The.Court.S01E17.mkv", "sample.mkv"]);

    assert_eq!(placed, "episode");
}

#[test]
fn an_episode_split_across_two_files_is_placed_as_one_episode() {
    let placed = placement(&["The.Court.S01E17.CD1.mkv", "The.Court.S01E17.CD2.mkv"]);

    assert_eq!(placed, "episode");
}

#[tokio::test]
async fn an_episode_download_of_several_files_places_each_episode() {
    let downloads = kroma::testing::temp_dir("import-span");
    let library = kroma::testing::temp_dir("import-span-lib");
    for episode in [17, 18, 19] {
        let file = format!("The.Court.S01E{episode}.1080p.WEB-DL.mkv");
        std::fs::write(downloads.path().join(file), "video").unwrap();
    }
    let moves = Moves::default();
    let rows = vec![episode_row("f1", downloads.path())];
    let resolve = kroma::testing::serve(ledger(rows), moves.clone()).await;
    let (base, token) = resolve().expect("the fake ledger is up");
    let host = ledger_host(&base, &token).with_libraries(vec![shows_in(library.path())]);

    kroma::testing::blocking(move || import_pass(&host, &|_| {}))
        .await
        .unwrap();

    let moves = moves.lock().unwrap();
    assert_eq!(
        (moves[0].0.as_str(), moves[0].1.as_str()),
        ("f1", "imported")
    );
    assert_eq!(moves[0].2.matches(".mkv").count(), 3, "{}", moves[0].2);
}
