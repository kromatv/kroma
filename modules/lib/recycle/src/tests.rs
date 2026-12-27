use std::time::Duration;

use kroma_module_host::testing::StubHost;
use kroma_testing::{temp_dir, TempDir};
use serde_json::json;

use super::*;

fn bin_in(dir: &TempDir) -> Bin {
    Bin {
        folder: dir.path().to_path_buf(),
        days: 30,
    }
}

fn written(path: PathBuf, body: &str) -> PathBuf {
    std::fs::write(&path, body).unwrap();
    path
}

fn left_days_ago(path: PathBuf, days: u64) -> PathBuf {
    let file = std::fs::OpenOptions::new().write(true).open(&path).unwrap();
    file.set_modified(SystemTime::now() - Duration::from_secs(SECS_A_DAY * days))
        .unwrap();
    path
}

fn day_folder(bin: &TempDir) -> PathBuf {
    let day = bin.path().join("2026-01-01");
    std::fs::create_dir(&day).unwrap();
    day
}

#[test]
fn a_server_that_named_no_folder_has_no_bin() {
    let blank = StubHost::new().with_setting(FOLDER, json!("  "));

    let bins = [StubHost::new(), blank].map(|host| Bin::chosen(&host));

    assert_eq!(bins, [None, None]);
}

#[test]
fn a_bin_keeps_a_file_thirty_days_unless_the_settings_say_otherwise() {
    let kept = |days: Option<i64>| {
        let host = StubHost::new().with_setting(FOLDER, json!(" /mnt/bin "));
        let host = match days {
            Some(days) => host.with_setting(DAYS, json!(days)),
            None => host,
        };
        Bin::chosen(&host).unwrap()
    };

    let bins = [None, Some(7), Some(0), Some(-3)].map(kept);

    let folder = PathBuf::from("/mnt/bin");
    let expected = [30, 7, 1, 1].map(|days| Bin {
        folder: folder.clone(),
        days,
    });
    assert_eq!(bins, expected);
}

#[test]
fn a_file_taken_out_of_the_library_waits_under_today() {
    let (lib, bin) = (temp_dir("recycle-lib"), temp_dir("recycle-bin"));
    let film = written(lib.path().join("Film 1080p.mkv"), "x");

    let at = bin_in(&bin).take(&film).unwrap();

    assert!(!film.exists());
    assert_eq!(at, bin.path().join(today()).join("Film 1080p.mkv"));
    assert_eq!(std::fs::read(&at).unwrap(), b"x");
}

#[test]
fn a_file_the_bin_cannot_take_leaves_nothing_behind() {
    let dir = temp_dir("bin");

    let taken = bin_in(&dir).take(&dir.path().join("Gone (2001).mkv"));

    assert!(taken.is_err());
    assert_eq!(entries(&dir.path().join(today())).count(), 0);
}

#[test]
#[cfg(unix)]
fn a_file_nobody_may_write_to_is_taken_all_the_same() {
    let dir = temp_dir("bin");
    let film = written(dir.path().join("Film (2001).mkv"), "film");
    let mut rights = std::fs::metadata(&film).unwrap().permissions();
    rights.set_readonly(true);
    std::fs::set_permissions(&film, rights).unwrap();

    let taken = bin_in(&dir).take(&film).unwrap();

    assert_eq!(std::fs::read_to_string(taken).unwrap(), "film");
}

#[test]
#[cfg(target_os = "linux")]
fn a_bin_on_another_disk_gets_a_copy_and_the_library_loses_the_file() {
    let library = temp_dir("library");
    let film = written(library.path().join("Film (2001).mkv"), "film");
    let folder = PathBuf::from("/dev/shm").join(library.path().file_name().unwrap());

    let taken = Bin { folder: folder.clone(), days: 30 }.take(&film).unwrap();

    assert_eq!(std::fs::read_to_string(taken).unwrap(), "film");
    assert!(!film.exists());
    std::fs::remove_dir_all(folder).unwrap();
}

#[test]
fn a_name_already_taken_that_day_is_numbered_with_or_without_an_extension() {
    let (lib, bin) = (temp_dir("recycle-twice-lib"), temp_dir("recycle-twice-bin"));
    let take = |name: &str| {
        let file = written(lib.path().join(name), "x");
        bin_in(&bin).take(&file).unwrap()
    };

    let taken = ["Film.mkv", "Film.mkv", "Film.mkv", "Film", "Film"].map(take);

    let day = bin.path().join(today());
    let expected = [
        "Film.mkv",
        "Film (2).mkv",
        "Film (3).mkv",
        "Film",
        "Film (2)",
    ];
    assert_eq!(taken, expected.map(|name| day.join(name)));
}

#[test]
fn a_file_older_than_the_bin_keeps_one_waits_from_the_day_it_left() {
    let (lib, bin) = (temp_dir("recycle-old-lib"), temp_dir("recycle-old-bin"));
    let film = left_days_ago(written(lib.path().join("Film.mkv"), "x"), 90);

    let at = bin_in(&bin).take(&film).unwrap();
    let cleared = bin_in(&bin).clear();

    assert_eq!(cleared, 0);
    assert!(at.exists());
}

#[test]
fn a_file_that_waited_long_enough_is_cleared_and_a_newer_one_stays() {
    let bin = temp_dir("recycle-stale");
    let day = day_folder(&bin);
    let old = left_days_ago(written(day.join("old.mkv"), "x"), 30);
    let newer = left_days_ago(written(day.join("newer.mkv"), "x"), 29);

    let cleared = bin_in(&bin).clear();

    assert_eq!(cleared, 1);
    assert!(!old.exists());
    assert!(newer.exists());
}

#[test]
fn a_library_the_bin_is_set_on_top_of_loses_nothing() {
    let media = temp_dir("recycle-media");
    let films = media.path().join("Film (1999)");
    std::fs::create_dir(&films).unwrap();
    let kept = [
        media.path().join("Film.mkv"),
        films.join("Film (1999).mkv"),
        media.path().join("2026-01-01.mkv"),
    ]
    .map(|path| left_days_ago(written(path, "x"), 400));

    let cleared = bin_in(&media).clear();

    assert_eq!(cleared, 0);
    assert!(kept.iter().all(|path| path.exists()));
}

#[test]
fn only_a_date_names_a_day() {
    let names = [
        "2026-01-01",
        "2026-01-011",
        "2026_01_01",
        "2026-0a-01",
        "Film (1999)",
    ];

    assert_eq!(names.map(is_day), [true, false, false, false, false]);
}

#[test]
fn a_folder_inside_a_day_is_left_alone() {
    let bin = temp_dir("recycle-nested");
    let nested = day_folder(&bin).join("Extras");
    std::fs::create_dir(&nested).unwrap();
    let extra = left_days_ago(written(nested.join("extra.mkv"), "x"), 400);

    let cleared = bin_in(&bin).clear();

    assert_eq!(cleared, 0);
    assert!(extra.exists());
}

#[test]
fn a_bin_that_is_not_there_yet_has_nothing_to_clear() {
    let parent = temp_dir("recycle-missing");
    let bin = Bin {
        folder: parent.path().join("bin"),
        days: 30,
    };

    assert_eq!(bin.clear(), 0);
}

#[test]
fn the_subtitles_of_a_video_are_the_files_that_carry_its_name() {
    let lib = temp_dir("recycle-subs");
    let film = written(lib.path().join("Film 1080p.mkv"), "x");
    let subtitle = written(lib.path().join("Film 1080p.fr.srt"), "x");
    written(lib.path().join("Other 1080p.mkv"), "x");
    written(lib.path().join("Other 1080p.fr.srt"), "x");

    let found = subtitles_of(&film);

    assert_eq!(found, [subtitle]);
}

#[test]
fn a_file_put_back_is_where_it_was_even_when_its_folder_is_gone() {
    let (bin, library) = (temp_dir("recycle-back"), temp_dir("recycle-home"));
    let home = library.path().join("Film (2010)/Film.mkv");
    let waiting = written(bin.path().join("Film.mkv"), "film");

    put_back(&waiting, &home).unwrap();

    assert_eq!(std::fs::read_to_string(&home).unwrap(), "film");
    assert!(!waiting.exists());
}

#[test]
fn a_file_put_back_never_replaces_the_one_that_took_its_place() {
    let (bin, library) = (temp_dir("recycle-taken"), temp_dir("recycle-new"));
    let home = written(library.path().join("Film.mkv"), "new");
    let waiting = written(bin.path().join("Film.mkv"), "old");

    let refused = put_back(&waiting, &home).unwrap_err();

    assert_eq!(refused.kind(), io::ErrorKind::AlreadyExists);
    assert_eq!(std::fs::read_to_string(&home).unwrap(), "new");
    assert!(waiting.exists());
}

#[test]
fn a_bin_says_which_folder_it_is_and_how_long_it_keeps() {
    let dir = temp_dir("recycle-says");

    let bin = bin_in(&dir);

    assert_eq!((bin.folder(), bin.days()), (dir.path(), 30));
}

#[test]
fn every_subtitle_of_a_film_counts_the_ones_in_its_subtitle_folder() {
    let release = temp_dir("recycle-subs");
    let at = |name: &str| release.path().join(name);
    std::fs::create_dir_all(at("Subs/Film")).unwrap();
    std::fs::create_dir(at("Extras")).unwrap();
    let film = written(at("Film.mkv"), "");
    let expected = ["Film.fr.srt", "Subs/2_English.srt", "Subs/Film/3_French.srt"]
        .map(|name| written(at(name), ""));
    written(at("Extras/Film.de.srt"), "");
    written(at("cover.jpg"), "");

    let mut found = every_subtitle_of(&film);

    found.sort();
    assert_eq!(found, expected);
    assert_eq!(subtitles_of(&film), [at("Film.fr.srt")]);
}
