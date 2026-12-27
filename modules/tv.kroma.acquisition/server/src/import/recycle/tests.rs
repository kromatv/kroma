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
fn the_subtitles_of_a_replaced_file_follow_it_into_the_recycle_bin() {
    let (lib, bin) = (dir("recycle-subs-lib"), dir("recycle-subs-bin"));
    let film = lib.path().join("Film 1080p.mkv");
    let subtitle = lib.path().join("Film 1080p.fr.srt");
    std::fs::write(&film, b"x").unwrap();
    std::fs::write(&subtitle, b"x").unwrap();

    let retired = retire_with_subtitles(&keeping(&bin), &film).unwrap();

    let day = bin.path().join(today_ymd());
    assert_eq!(retired, Retired::Recycled(day.join("Film 1080p.mkv")));
    assert!(day.join("Film 1080p.fr.srt").exists());
    assert!(!film.exists());
    assert!(!subtitle.exists(), "the subtitle named a file that is gone");
}

#[test]
fn a_subtitle_the_recycle_bin_has_no_free_name_for_stays_behind() {
    let (lib, bin) = (dir("recycle-long-lib"), dir("recycle-long-bin"));
    let name = "f".repeat(248);
    let day = bin.path().join(today_ymd());
    std::fs::create_dir(&day).unwrap();
    for file in [
        lib.path().join(format!("{name}.mkv")),
        lib.path().join(format!("{name}.fr.srt")),
        day.join(format!("{name}.fr.srt")),
    ] {
        std::fs::write(file, b"x").unwrap();
    }

    let film = lib.path().join(format!("{name}.mkv"));
    let retired = retire_with_subtitles(&keeping(&bin), &film).unwrap();

    assert_eq!(retired, Retired::Recycled(day.join(format!("{name}.mkv"))));
    assert!(lib.path().join(format!("{name}.fr.srt")).exists());
}

#[test]
fn a_file_just_replaced_is_still_there_after_the_recycle_bin_is_emptied() {
    let (lib, bin) = (dir("recycle-kept-lib"), dir("recycle-kept-bin"));
    let host = keeping(&bin);
    let film = lib.path().join("Film 1080p.mkv");
    std::fs::write(&film, b"x").unwrap();

    let retired = retire(&host, &film).unwrap();
    let cleared = empty_recycle_bin(&host);

    let at = bin.path().join(today_ymd()).join("Film 1080p.mkv");
    assert_eq!(cleared, 0);
    assert!(at.exists());
    assert_eq!(retired, Retired::Recycled(at));
}

#[test]
fn with_no_recycle_bin_there_is_nothing_to_clear() {
    assert_eq!(empty_recycle_bin(&StubHost::new()), 0);
}
