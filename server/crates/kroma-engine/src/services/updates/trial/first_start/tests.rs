use anyhow::anyhow;

use super::*;

const PREVIOUS: u64 = 3_600_000;

struct Installed {
    _dir: kroma_testing::TempDir,
    config: Config,
    releases: PathBuf,
}

fn replaced(schema: u32, database: u32) -> Installed {
    let dir = kroma_testing::temp_dir("on-trial");
    let releases = dir.path().join("releases");
    let config = Config {
        data_dir: dir.path().to_path_buf(),
        self_update_dir: Some(releases.clone()),
        ..Config::default()
    };
    let build = build_info().number;
    for (folder, server) in [(build.to_string(), "new"), (KEPT.to_string(), "before")] {
        std::fs::create_dir_all(releases.join(&folder)).unwrap();
        std::fs::write(releases.join(folder).join("server"), server).unwrap();
    }
    let trial = Trial {
        build,
        previous: PREVIOUS,
        schema,
        database,
        starts: 0,
        reason: None,
    };
    write(&releases.join(NOTE), &trial).unwrap();
    Installed {
        _dir: dir,
        config,
        releases,
    }
}

impl Installed {
    fn starts(&self) -> OnTrial {
        OnTrial::of(&self.config).unwrap()
    }

    fn server_of(&self, folder: &str) -> Option<String> {
        std::fs::read_to_string(self.releases.join(folder).join("server")).ok()
    }
}

fn current() -> u32 {
    kroma_db::schema_version()
}

#[test]
fn a_build_that_failed_once_gives_its_place_back_the_next_time_it_starts() {
    let installed = replaced(current(), current());

    let first = installed.starts();
    let went_on = !first.gives_its_place_back();
    let again = first.failed(&anyhow!("step 71 failed\nCREATE TABLE more"));
    let gave_back = installed.starts().gives_its_place_back();

    let build = build_info().number.to_string();
    let word: Word = read(&installed.releases.join(WORD)).unwrap();
    assert!(went_on && again && gave_back);
    assert_eq!(installed.server_of("3600000").unwrap(), "before");
    assert_eq!(installed.server_of(&build), None);
    assert_eq!(installed.server_of(REFUSED), None);
    assert_eq!(word.reason.unwrap(), "step 71 failed");
    assert!(OnTrial::of(&installed.config).is_none());
}

#[test]
fn a_build_gives_its_place_back_to_one_that_never_left_its_folder() {
    let installed = replaced(current(), current());
    let before = installed.releases.join(PREVIOUS.to_string());
    std::fs::rename(installed.releases.join(KEPT), before).unwrap();
    installed.starts().failed(&anyhow!("no disk"));

    let gave_back = installed.starts().gives_its_place_back();

    assert!(gave_back);
    assert_eq!(installed.server_of("3600000").unwrap(), "before");
}

#[test]
fn a_reason_of_many_words_is_cut_to_what_admin_can_show() {
    let installed = replaced(current(), current());

    installed.starts().failed(&anyhow!("é".repeat(2_000)));

    let reason = installed.starts().trial.reason.unwrap();
    assert_eq!(reason.chars().count(), 300);
}

#[test]
fn a_start_cut_short_is_tried_once_more_before_the_build_gives_its_place_back() {
    let installed = replaced(current(), current());

    let starts: Vec<bool> = (0..3)
        .map(|_| installed.starts().gives_its_place_back())
        .collect();

    assert_eq!(starts, [false, false, true]);
    assert_eq!(installed.server_of("3600000").unwrap(), "before");
}

#[test]
fn a_build_that_served_has_nothing_to_go_back_to() {
    let installed = replaced(current(), current());
    let trial = installed.starts();
    trial.gives_its_place_back();

    trial.passed();

    assert!(OnTrial::of(&installed.config).is_none());
    assert!(!trial.failed(&anyhow!("the port closed")));
    assert_eq!(installed.server_of(KEPT), None);
}

#[test]
fn a_build_stays_when_the_one_before_would_not_read_the_database() {
    let installed = replaced(1, 1);
    kroma_db::init(&installed.config.db_path()).unwrap();
    installed.starts().failed(&anyhow!("step 71 failed"));

    let gave_back = installed.starts().gives_its_place_back();

    assert!(!gave_back);
    assert!(installed
        .server_of(&build_info().number.to_string())
        .is_some());
    assert!(OnTrial::of(&installed.config).is_none());
}

#[test]
fn a_note_about_another_build_is_removed_with_what_it_kept() {
    let installed = replaced(current(), current());
    let other = Trial {
        build: 1,
        ..installed.starts().trial
    };
    write(&installed.releases.join(NOTE), &other).unwrap();

    let trial = OnTrial::of(&installed.config);

    assert!(trial.is_none());
    assert_eq!(installed.server_of(KEPT), None);
}

#[test]
fn a_build_that_hands_over_in_its_first_minute_keeps_what_it_left_for_the_next() {
    let installed = replaced(current(), current());
    let trial = installed.starts();
    let next = Trial {
        build: build_info().number + 1,
        ..trial.trial.clone()
    };
    write(&installed.releases.join(NOTE), &next).unwrap();

    trial.passed();

    assert_eq!(read::<Trial>(&installed.releases.join(NOTE)), Some(next));
    assert_eq!(installed.server_of(KEPT).unwrap(), "before");
}

#[tokio::test(start_paused = true)]
async fn a_build_passes_after_a_minute_of_serving_and_deletes_the_one_it_replaced() {
    let installed = replaced(current(), current());
    let hidden = installed.releases.join(".replaced-3600000");
    std::fs::create_dir(&hidden).unwrap();
    let since = tokio::time::Instant::now();

    installed.starts().passes_by_serving().await;

    assert_eq!(since.elapsed().as_secs(), 60);
    assert!(OnTrial::of(&installed.config).is_none());
    assert!(!hidden.exists());
}
