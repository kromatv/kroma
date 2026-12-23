use super::stage::{Stage, film, series};
use crate::import::content::NoVideo;
use crate::import::save_path::FilesGone;
use crate::points::torrents::DownloadRow;

const RELEASE: &str = "The.Matrix.1999.1080p.BluRay.x264-GRP";

fn stage(tag: &str) -> Stage {
    let stage = Stage::new(tag);
    stage.holds(&format!("downloads/{RELEASE}/{RELEASE}.mkv"));
    stage
}

fn refusal(stage: &Stage, row: &DownloadRow) -> String {
    let refused = stage.import(row).unwrap_err().to_string();
    assert!(stage.files("films").is_empty());
    assert!(stage.files("series").is_empty());
    refused
}

#[test]
fn a_download_with_no_folder_says_the_client_did_not_report_it() {
    let stage = stage("refused-no-folder");
    let row = DownloadRow {
        save_path: None,
        ..film(&stage, RELEASE)
    };

    assert_eq!(
        refusal(&stage, &row),
        "download folder unknown (external client did not report it)"
    );
}

#[test]
fn a_download_in_a_folder_the_module_cannot_open_says_where_to_add_it() {
    let stage = stage("refused-not-held");
    let row = DownloadRow {
        save_path: Some("no-such-folder/The.Matrix".into()),
        ..film(&stage, RELEASE)
    };

    assert_eq!(
        refusal(&stage, &row),
        "no-such-folder/The.Matrix is in no folder the download modules may open: add it to Download folders under Admin > Acquisition, or mount its drive if it is listed there already. If this server knows it by another path, name both in its download client under Admin > Downloads"
    );
}

#[test]
fn a_download_whose_folder_was_removed_says_which_one_is_gone() {
    let stage = stage("refused-gone");

    let refused = stage.import(&film(&stage, "Removed")).unwrap_err();

    assert!(refused.is::<FilesGone>());
    assert_eq!(
        refused.to_string(),
        format!(
            "the downloaded files are gone, {} no longer exists",
            stage.path("downloads/Removed").display()
        )
    );
}

#[test]
fn a_download_that_holds_no_video_says_what_it_holds() {
    let stage = Stage::new("refused-no-video");
    stage.holds(&format!("downloads/{RELEASE}/readme.txt"));

    let refused = stage.import(&film(&stage, RELEASE)).unwrap_err();

    assert!(refused.is::<NoVideo>());
    assert_eq!(
        refused.to_string(),
        "the download holds no video file, only readme.txt"
    );
}

#[test]
fn a_download_is_refused_when_no_library_is_configured() {
    let stage = stage("refused-no-library").with_libraries(Vec::new());

    assert_eq!(
        refusal(&stage, &film(&stage, RELEASE)),
        "no library configured"
    );
}

#[test]
fn a_download_is_refused_when_its_library_has_no_folder() {
    let stage = stage("refused-no-library-folder");
    let films = kroma::host::LibraryFolders {
        folders: Vec::new(),
        ..super::stage::library(&stage.path(""), "films", "Films", "movies")
    };
    let stage = stage.with_libraries(vec![films]);

    assert_eq!(
        refusal(&stage, &film(&stage, RELEASE)),
        "library Films has no folder"
    );
}

#[test]
fn a_download_of_an_unknown_kind_is_refused() {
    let stage = stage("refused-kind");

    assert_eq!(
        refusal(&stage, &series(&stage, "album", RELEASE)),
        "unknown download kind \"album\""
    );
}
