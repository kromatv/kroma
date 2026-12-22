use super::*;

fn write(path: &Path, body: &str) {
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, body).unwrap();
}

fn shared_folder(tag: &str) -> kroma::testing::TempDir {
    let scratch = kroma::testing::temp_dir(&format!("content-{tag}"));
    write(
        &scratch.path().join("Other.Film.2160p/Other.Film.2160p.mkv"),
        "xxxxxxxxxxxxxxxxxxxx",
    );
    write(
        &scratch.path().join("Wanted.S01E01/Wanted.S01E01.mkv"),
        "xx",
    );
    scratch
}

#[test]
fn a_torrent_that_names_its_files_imports_none_of_its_neighbours() {
    let shared = shared_folder("named");

    let content = Content::under(
        shared.path(),
        &["Wanted.S01E01/Wanted.S01E01.mkv".to_string()],
    )
    .unwrap();

    assert_eq!(
        content.largest_video(),
        Some(
            shared
                .path()
                .join("Wanted.S01E01/Wanted.S01E01.mkv")
                .as_path()
        )
    );
}

#[test]
fn a_torrent_whose_engine_named_no_file_falls_back_to_the_whole_folder() {
    let shared = shared_folder("unnamed");

    let content = Content::under(shared.path(), &[]).unwrap();

    assert_eq!(content.files().len(), 2);
    assert_eq!(
        content.largest_video(),
        Some(
            shared
                .path()
                .join("Other.Film.2160p/Other.Film.2160p.mkv")
                .as_path()
        )
    );
}

#[test]
fn a_file_the_engine_names_against_another_root_is_found_by_its_tail() {
    let shared = shared_folder("tail");

    let content = Content::under(shared.path(), &["Wanted.S01E01.mkv".to_string()]).unwrap();

    assert_eq!(content.files().len(), 1);
    assert!(content.files()[0].ends_with("Wanted.S01E01/Wanted.S01E01.mkv"));
}

#[test]
fn a_named_file_that_is_nowhere_is_dropped_rather_than_imported() {
    let shared = shared_folder("missing");

    let content = Content::under(
        shared.path(),
        &[
            "Wanted.S01E01/Wanted.S01E01.mkv".to_string(),
            "Wanted.S01E02/Wanted.S01E02.mkv".to_string(),
        ],
    )
    .unwrap();

    assert_eq!(content.files().len(), 1);
}

#[test]
fn named_files_missing_from_a_shared_folder_import_no_other_download() {
    let shared = shared_folder("named-missing");

    let err = Content::under(shared.path(), &["Gone.Film/Gone.Film.mkv".to_string()])
        .err()
        .unwrap()
        .to_string();

    assert!(
        err.contains("video files the download client named"),
        "{err}"
    );
}

#[test]
fn a_named_file_that_is_no_video_and_nowhere_yet_is_waited_for() {
    let shared = shared_folder("named-subtitle");

    let err = Content::under(shared.path(), &["Gone.Film/Gone.Film.srt".to_string()])
        .err()
        .unwrap()
        .to_string();

    assert!(
        err.starts_with("none of the 1 file(s) the download client named"),
        "{err}"
    );
}

#[test]
fn a_readme_arriving_before_the_video_does_not_fail_the_release() {
    let scratch = kroma::testing::temp_dir("content-late-video");
    write(&scratch.path().join("readme.txt"), "notes");
    let named = ["readme.txt".to_string(), "feature.mkv".to_string()];

    let err = Content::under(scratch.path(), &named).err().unwrap();
    assert!(!err.is::<NoVideo>());
    write(&scratch.path().join("feature.mkv"), "video");
    assert_eq!(
        Content::under(scratch.path(), &named)
            .unwrap()
            .videos()
            .len(),
        1
    );
}

#[test]
fn a_download_of_no_video_says_which_files_it_holds() {
    let scratch = kroma::testing::temp_dir("content-exe");
    write(&scratch.path().join("Film.2024/Film.2024.exe"), "MZ");
    write(&scratch.path().join("Film.2024/readme.txt"), "run me");

    let content = Content::under(scratch.path(), &[]).unwrap();

    assert!(content.videos().is_empty());
    let said = content.main_video("/downloads").unwrap_err();
    assert!(said.is::<NoVideo>());
    assert!(said.to_string().contains("Film.2024.exe"), "{said}");
}

#[test]
fn an_empty_download_folder_is_not_called_a_release_without_video() {
    let scratch = kroma::testing::temp_dir("content-empty");

    let content = Content::under(scratch.path(), &[]).unwrap();

    let said = content.main_video("/downloads/x").unwrap_err();
    assert!(!said.is::<NoVideo>());
    assert!(said.to_string().contains("no video file found"), "{said}");
}

#[test]
fn a_sample_is_never_the_video_a_release_is_imported_from() {
    let scratch = kroma::testing::temp_dir("content-sample");
    write(&scratch.path().join("sample.mkv"), "xxxxxxxxxxxx");
    write(&scratch.path().join("feature.mkv"), "xx");

    let content = Content::under(scratch.path(), &[]).unwrap();

    assert_eq!(
        content.largest_video(),
        Some(scratch.path().join("feature.mkv").as_path())
    );
}

#[test]
fn a_save_path_that_is_the_file_itself_is_that_one_file() {
    let scratch = kroma::testing::temp_dir("content-one-file");
    let file = scratch
        .path()
        .join("Kroma.Test.2026.1080p.WEB-DL.x264-GRP.mkv");
    write(&file, "xx");

    let content = Content::under(&file, &[]).unwrap();

    assert_eq!(content.videos(), vec![file]);
}
