use std::time::Duration;

use anyhow::bail;
use kroma_config::Config;

use super::*;
use crate::boot::startup::name_this_build;

struct Installed {
    _dir: kroma_testing::TempDir,
    config: Config,
}

impl Installed {
    fn updated() -> Self {
        name_this_build();
        let dir = kroma_testing::temp_dir("boot-trial");
        let releases = dir.path().join("releases");
        let build: u64 = crate::BUILD.trim().parse().unwrap_or(0);
        std::fs::create_dir_all(releases.join(build.to_string())).unwrap();
        std::fs::create_dir_all(releases.join(".previous")).unwrap();
        let note = serde_json::json!({
            "build": build,
            "previous": 3_600_000,
            "schema": kroma_db::schema_version(),
            "database": kroma_db::schema_version(),
        });
        std::fs::write(releases.join(".on-trial.json"), note.to_string()).unwrap();
        let config = Config {
            data_dir: dir.path().to_path_buf(),
            self_update_dir: Some(releases),
            ..Config::default()
        };
        Self { _dir: dir, config }
    }

    fn trial(&self) -> Option<OnTrial> {
        OnTrial::of(&self.config)
    }

    fn went_back(&self) -> bool {
        let releases = self.config.self_update_dir.as_deref().unwrap();
        releases.join("3600000").is_dir()
    }
}

#[tokio::test]
async fn an_update_that_fails_to_start_starts_the_build_before_it() {
    let installed = Installed::updated();

    let first = watched(installed.trial(), async { bail!("step 71 failed") }).await;
    let again = watched(installed.trial(), async { panic!("never run") }).await;

    assert_eq!(first.unwrap(), Ended::GoesBack);
    assert_eq!(again.unwrap(), Ended::GoesBack);
    assert!(installed.went_back());
    assert!(installed.trial().is_none());
}

#[tokio::test]
async fn an_update_that_crashes_while_it_starts_counts_as_one_that_failed() {
    let installed = Installed::updated();

    let ended = watched(installed.trial(), async { panic!("no such table") }).await;

    assert_eq!(ended.unwrap(), Ended::GoesBack);
    assert!(installed.trial().unwrap().gives_its_place_back());
}

#[tokio::test]
async fn an_update_whose_trial_is_over_when_it_fails_stays_in_its_place() {
    let installed = Installed::updated();
    let note = installed.config.self_update_dir.as_deref().unwrap().join(".on-trial.json");
    let once_kept = async move {
        std::fs::remove_file(note).unwrap();
        bail!("the disk is full")
    };

    let ended = watched(installed.trial(), once_kept).await;

    assert_eq!(ended.unwrap_err().to_string(), "the disk is full");
    assert!(!installed.went_back());
}

#[tokio::test(start_paused = true)]
async fn an_update_that_takes_an_hour_to_start_is_kept() {
    let installed = Installed::updated();
    let slow = async {
        tokio::time::sleep(Duration::from_secs(3600)).await;
        Ok(())
    };

    let ended = watched(installed.trial(), slow).await;

    assert_eq!(ended.unwrap(), Ended::Served);
    assert!(!installed.went_back());
}

#[tokio::test]
async fn an_update_stopped_on_request_is_kept() {
    let installed = Installed::updated();

    let ended = watched(installed.trial(), async { Ok(()) }).await;

    assert_eq!(ended.unwrap(), Ended::Served);
    assert!(installed.trial().is_none());
    assert!(!installed.went_back());
}

#[tokio::test]
async fn a_server_no_update_installed_ends_as_it_always_did() {
    let stopped = watched(None, async { Ok(()) }).await;
    let failed = watched(None, async { bail!("the port is taken") }).await;

    assert_eq!(stopped.unwrap(), Ended::Served);
    assert_eq!(failed.unwrap_err().to_string(), "the port is taken");
}
