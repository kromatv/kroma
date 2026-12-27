use std::path::{Path, PathBuf};
use std::time::SystemTime;

use anyhow::Result;

use super::{idle_for, save_operation, Operation};
use crate::services::backup::{export_whole, write_private};
use crate::state::SharedState;

const KEPT_BACKUPS: usize = 5;

pub(in crate::services::updates) fn prepare(state: &SharedState, op: &mut Operation) -> Result<()> {
    backup(state, &op.id)?;
    // A stream might have started while the backup was being written. Recheck
    // just before handing off to the host, including an opt-out made meanwhile.
    if !idle_for(state, op) {
        op.phase = "deferred".into();
        return save_operation(state, op);
    }
    match state.config.update_dir.as_deref() {
        Some(dir) => publish(state, dir, op),
        None => crate::services::updates::package::start(state, op),
    }
}

fn backup(state: &SharedState, id: &str) -> Result<()> {
    let folder = state.config.data_dir.join("update-backups");
    std::fs::create_dir_all(&folder)?;
    let bytes = export_whole(&state.db, &state.config.data_dir)?;
    write_private(&folder.join(format!("{id}.zip")), &bytes)?;
    prune(&folder)
}

fn prune(folder: &Path) -> Result<()> {
    let mut saved: Vec<(SystemTime, PathBuf)> = std::fs::read_dir(folder)?
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.extension().is_some_and(|kind| kind == "zip"))
        .filter_map(|path| Some((path.metadata().ok()?.modified().ok()?, path)))
        .collect();
    saved.sort_unstable();
    for (_, old) in saved.iter().rev().skip(KEPT_BACKUPS) {
        std::fs::remove_file(old)?;
    }
    Ok(())
}

fn publish(state: &SharedState, dir: &Path, op: &mut Operation) -> Result<()> {
    op.phase = "queued".into();
    save_operation(state, op)?;
    let tmp = dir.join("request.tmp");
    std::fs::write(&tmp, serde_json::to_vec(&op)?)?;
    std::fs::rename(tmp, dir.join("request.json"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::fs::File;
    use std::time::Duration;

    use super::*;
    use crate::test_support::test_state;

    fn broken_module(data_dir: &Path) -> PathBuf {
        let broken = data_dir.join("databases/tv.kroma.broken");
        std::fs::create_dir_all(&broken).unwrap();
        broken.join("module.sqlite")
    }

    #[test]
    fn a_damaged_database_goes_into_the_backup_as_it_is_and_the_update_goes_on() {
        let state = test_state();
        let data = &state.config.data_dir;
        let damaged = "not a database".repeat(100);
        std::fs::write(broken_module(data), &damaged).unwrap();

        backup(&state, "now").unwrap();

        let zip = File::open(data.join("update-backups/now.zip")).unwrap();
        let mut zip = zip::ZipArchive::new(zip).unwrap();
        let entry = zip
            .by_name("damaged/tv.kroma.broken/module.sqlite")
            .unwrap();
        assert_eq!(std::io::read_to_string(entry).unwrap(), damaged);
    }

    #[test]
    fn an_update_waits_while_a_database_cannot_be_read_at_all() {
        let state = test_state();
        let data = &state.config.data_dir;
        std::fs::write(broken_module(data), "not a database").unwrap();
        std::fs::create_dir(broken_module(data).with_file_name("module.sqlite-wal")).unwrap();

        let refused = backup(&state, "now").unwrap_err();

        assert!(refused.to_string().contains("tv.kroma.broken"), "{refused}");
        assert!(!data.join("update-backups/now.zip").exists());
    }

    #[test]
    fn an_update_keeps_its_own_backup_and_the_four_before_it() {
        let state = test_state();
        let folder = state.config.data_dir.join("update-backups");
        std::fs::create_dir_all(&folder).unwrap();
        for age in 1..=7 {
            let old = File::create(folder.join(format!("{age}.zip"))).unwrap();
            let then = SystemTime::now() - Duration::from_secs(age * 3600);
            old.set_modified(then).unwrap();
        }
        File::create(folder.join("mine.txt")).unwrap();

        backup(&state, "now").unwrap();

        let mut names: Vec<_> = std::fs::read_dir(&folder)
            .unwrap()
            .map(|entry| entry.unwrap().file_name())
            .collect();
        names.sort();
        assert_eq!(
            names,
            ["1.zip", "2.zip", "3.zip", "4.zip", "mine.txt", "now.zip"]
        );
    }
}
