use super::*;
use kroma::host::testing::StubHost;
use kroma_module_sdk::requests::lifecycle::today_ymd;

fn dir(tag: &str) -> kroma::testing::TempDir {
    kroma::testing::temp_dir(tag)
}

fn keeping(bin: &kroma::testing::TempDir) -> StubHost {
    StubHost::new().with_setting(
        "acqRecycleBin",
        serde_json::json!(bin.path().to_string_lossy()),
    )
}

fn age(file: &Path, days: u64) {
    let long_ago = SystemTime::now() - Duration::from_secs(days * 24 * 60 * 60);
    std::fs::OpenOptions::new()
        .write(true)
        .open(file)
        .unwrap()
        .set_modified(long_ago)
        .unwrap();
}

#[test]
fn with_no_recycle_bin_a_replaced_file_is_deleted() {
    let lib = dir("recycle-none");
    let file = lib.path().join("Film 1080p.mkv");
    std::fs::write(&file, b"x").unwrap();

    let retired = retire(&StubHost::new(), &file).unwrap();

    assert_eq!(retired, Retired::Deleted);
    assert!(!file.exists());
}

#[test]
fn with_a_recycle_bin_a_replaced_file_is_moved_under_the_day() {
    let lib = dir("recycle-lib");
    let bin = dir("recycle-bin");
    let host = keeping(&bin);
    let file = lib.path().join("Film 1080p.mkv");
    std::fs::write(&file, b"x").unwrap();

    let Retired::Recycled(at) = retire(&host, &file).unwrap() else {
        panic!("expected the file in the bin");
    };

    assert!(!file.exists());
    assert!(at.starts_with(bin.path()));
    assert_eq!(std::fs::read(&at).unwrap(), b"x");
}

#[test]
fn files_of_the_same_name_are_numbered_rather_than_overwritten() {
    let lib = dir("recycle-twice-lib");
    let bin = dir("recycle-twice-bin");
    let host = keeping(&bin);
    let file = lib.path().join("Film.mkv");
    let recycle = |body: &str| {
        std::fs::write(&file, body).unwrap();
        retire(&host, &file).unwrap()
    };

    let retired = ["one", "two", "three"].map(recycle);

    let day = bin.path().join(today_ymd());
    let binned = ["Film.mkv", "Film (2).mkv", "Film (3).mkv"].map(|name| day.join(name));
    assert_eq!(retired, binned.clone().map(Retired::Recycled));
    assert_eq!(
        binned.map(|path| std::fs::read_to_string(path).unwrap()),
        ["one", "two", "three"]
    );
}

#[test]
fn a_second_file_without_an_extension_is_numbered_too() {
    let lib = dir("recycle-bare-lib");
    let bin = dir("recycle-bare-bin");
    let host = keeping(&bin);
    let file = lib.path().join("Film");
    std::fs::write(&file, b"one").unwrap();
    retire(&host, &file).unwrap();
    std::fs::write(&file, b"two").unwrap();

    let second = retire(&host, &file).unwrap();

    assert_eq!(
        second,
        Retired::Recycled(bin.path().join(today_ymd()).join("Film (2)"))
    );
}

#[test]
fn a_file_older_than_the_retention_survives_the_cleanup_that_follows_its_move() {
    let lib = dir("recycle-old-lib");
    let bin = dir("recycle-old-bin");
    let host = keeping(&bin);
    let file = lib.path().join("Film 1080p.mkv");
    std::fs::write(&file, b"x").unwrap();
    age(&file, 90);

    let Retired::Recycled(at) = retire(&host, &file).unwrap() else {
        panic!("expected the file in the bin");
    };

    assert_eq!(empty_recycle_bin(&host), 0);
    assert!(at.exists());
}

#[test]
fn the_subtitles_of_a_replaced_file_follow_it_out_of_the_library() {
    let lib = dir("recycle-subs-lib");
    let bin = dir("recycle-subs-bin");
    let host = keeping(&bin);
    let film = lib.path().join("Film 1080p.mkv");
    let subtitle = lib.path().join("Film 1080p.fr.srt");
    std::fs::write(&film, b"x").unwrap();
    std::fs::write(&subtitle, b"1\n00:00:01,000 --> 00:00:02,000\nbonjour\n").unwrap();

    retire_with_subtitles(&host, &film).unwrap();

    assert!(!film.exists());
    assert!(!subtitle.exists(), "the subtitle named a file that is gone");
    assert_eq!(
        std::fs::read_dir(bin.path().join(today_ymd()))
            .unwrap()
            .count(),
        2
    );
}

#[test]
fn a_fresh_file_survives_emptying_the_bin() {
    let bin = dir("recycle-fresh");
    let host = keeping(&bin);
    std::fs::write(bin.path().join("kept.mkv"), b"x").unwrap();

    let removed = empty_recycle_bin(&host);

    assert_eq!(removed, 0);
    assert!(bin.path().join("kept.mkv").exists());
}

#[test]
fn a_file_kept_longer_than_the_retention_is_cleared_and_a_newer_one_stays() {
    let bin = dir("recycle-stale");
    let host = keeping(&bin).with_setting("acqRecycleDays", serde_json::json!(7));
    let day = bin.path().join("2026-01-01");
    std::fs::create_dir(&day).unwrap();
    for (name, days) in [("old.mkv", 8), ("newer.mkv", 6)] {
        std::fs::write(day.join(name), b"x").unwrap();
        age(&day.join(name), days);
    }

    let removed = empty_recycle_bin(&host);

    assert_eq!(removed, 1);
    assert!(!day.join("old.mkv").exists());
    assert!(day.join("newer.mkv").exists());
}

#[test]
fn a_file_is_kept_thirty_days_when_no_retention_is_set() {
    let bin = dir("recycle-default");
    for (name, days) in [("old.mkv", 31), ("newer.mkv", 29)] {
        std::fs::write(bin.path().join(name), b"x").unwrap();
        age(&bin.path().join(name), days);
    }

    let removed = empty_recycle_bin(&keeping(&bin));

    assert_eq!(removed, 1);
    assert!(bin.path().join("newer.mkv").exists());
}

#[test]
fn a_retention_of_no_day_still_keeps_a_file_for_one() {
    let bin = dir("recycle-zero");
    let host = keeping(&bin).with_setting("acqRecycleDays", serde_json::json!(0));
    std::fs::write(bin.path().join("fresh.mkv"), b"x").unwrap();

    let removed = empty_recycle_bin(&host);

    assert_eq!(removed, 0);
}

#[test]
fn with_no_recycle_bin_there_is_nothing_to_clear() {
    assert_eq!(empty_recycle_bin(&StubHost::new()), 0);
}
