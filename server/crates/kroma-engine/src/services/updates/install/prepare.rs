use std::path::Path;

use anyhow::Result;

use super::{idle_for, save_operation, Operation};
use crate::state::SharedState;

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
    // A portable backup is made before the host sees a request. Failure here
    // leaves the running installation untouched. Backups contain credentials.
    let backups = state.config.data_dir.join("update-backups");
    std::fs::create_dir_all(&backups)?;
    let bytes = crate::services::backup::export(&state.db, &state.config.data_dir, None)?;
    let mut options = std::fs::OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    use std::io::Write;
    let mut backup = options.open(backups.join(format!("{id}.zip")))?;
    backup.write_all(&bytes)?;
    backup.sync_all()?;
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
