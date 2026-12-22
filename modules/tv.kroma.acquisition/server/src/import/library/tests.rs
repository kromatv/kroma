use serde_json::json;

use kroma::host::testing::StubHost;

use super::*;

fn library(name: &str, kind: &str) -> LibraryFolders {
    LibraryFolders {
        id: name.to_lowercase(),
        kind: kind.into(),
        name: name.into(),
        folders: vec![format!("/media/{name}"), "/overflow".into()],
    }
}

fn host() -> StubHost {
    StubHost::new().with_libraries(vec![
        library("Home", "videos"),
        library("Films", "movies"),
        library("Kids", "movies"),
        library("Series", "shows"),
        library("Auto", "shows"),
    ])
}

fn chosen(host: &StubHost, kind: RequestKind) -> String {
    target_library(host, kind).unwrap().name
}

#[test]
fn each_kind_of_title_goes_to_the_first_library_that_holds_it() {
    let host = host();

    assert_eq!(chosen(&host, RequestKind::Movie), "Films");
    assert_eq!(chosen(&host, RequestKind::Show), "Series");
}

#[test]
fn each_kind_of_title_goes_to_the_library_its_setting_names() {
    let host = host()
        .with_setting("acqMovieLibrary", json!("Kids"))
        .with_setting("acqSeriesLibrary", json!("Home"));

    assert_eq!(chosen(&host, RequestKind::Movie), "Kids");
    assert_eq!(chosen(&host, RequestKind::Show), "Home");
}

#[test]
fn a_setting_that_names_no_library_falls_back_to_the_kind() {
    let host = host()
        .with_setting("acqMovieLibrary", json!("Deleted"))
        .with_setting("acqSeriesLibrary", json!(""));

    assert_eq!(chosen(&host, RequestKind::Movie), "Films");
    assert_eq!(chosen(&host, RequestKind::Show), "Series");
}

#[test]
fn a_title_no_library_holds_the_kind_of_goes_to_the_first() {
    let host = StubHost::new().with_libraries(vec![library("Home", "videos")]);

    assert_eq!(chosen(&host, RequestKind::Movie), "Home");
}

#[test]
fn a_host_with_no_library_refuses() {
    let refused = target_library(&StubHost::new(), RequestKind::Movie).unwrap_err();

    assert_eq!(refused.to_string(), "no library configured");
}

#[test]
fn an_import_lands_in_the_first_folder_of_its_library() {
    let root = root_of(&library("Films", "movies")).unwrap();

    assert_eq!(root, PathBuf::from("/media/Films"));
}
