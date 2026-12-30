//! Keeps the small pictures of the library in the memory the machine leaves
//! free. A page draws dozens of them at once, and a hard disk that has to look
//! for each keeps the last ones waiting for a third of a second.

use std::path::Path;
use std::time::Duration;

use kroma_perf::Counted;
use tokio::task::{spawn_blocking, JoinHandle};
use tokio::time::{sleep, Instant};

use crate::infra::image::batches_within;
use crate::state::SharedState;

const AFTER_START: Duration = Duration::from_secs(3 * 60);
const EVERY: Duration = Duration::from_secs(60 * 60);
const AT_ONCE: usize = 256;
const RESTS_PER_BATCH: u32 = 3;
const SHARE: u64 = 2;

/// Has the system read the pictures that lie side by side, as many as half of
/// the memory the machine can spare holds, three minutes after the start, when
/// the disks are quiet again, and once an hour from then on for those it gave
/// up (job `pictures.kept`). The disk rests three times as long as each few
/// took. Where the machine does not say what it can spare, none is read.
pub fn keep_in_memory(state: &SharedState) -> JoinHandle<()> {
    let data_dir = state.config.data_dir.clone();
    tokio::spawn(async move {
        sleep(AFTER_START).await;
        loop {
            fetch_within(&data_dir, room_on(Counted::now())).await;
            sleep(EVERY).await;
        }
    })
}

fn room_on(machine: Option<Counted>) -> u64 {
    machine.map_or(0, |seen| seen.available_bytes / SHARE)
}

fn rest_after(took: Duration) -> Duration {
    took * RESTS_PER_BATCH
}

async fn fetch_within(data_dir: &Path, room: u64) -> u64 {
    let library = data_dir.to_path_buf();
    let batches = spawn_blocking(move || batches_within(&library, room, AT_ONCE)).await;
    let mut fetched = 0;
    for batch in batches.unwrap_or_default() {
        let (data_dir, started) = (data_dir.to_path_buf(), Instant::now());
        let fetch = move || kroma_perf::job("pictures.kept", || batch.fetch(&data_dir));
        fetched += spawn_blocking(fetch).await.unwrap_or(0);
        sleep(rest_after(started.elapsed())).await;
    }
    fetched
}

#[cfg(test)]
mod tests;
