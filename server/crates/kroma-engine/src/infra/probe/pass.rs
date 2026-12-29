//! Probing a whole library: the phase-2 background pass, its worker pool, and
//! the single-file write both it and the `pipeline.probe` stage go through.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread;

use kroma_media::machine;
use tracing::{info, warn};

use crate::db::{self, FileProbe, Pool};
use crate::infra::events::{Bus, ServerEvent};
use crate::infra::image::images_dir;
use crate::infra::workers::share_out;
use crate::services::activity::{self, Shared as Activity};
use crate::services::art_embedded::{self, Video};
use crate::services::chapters;
use crate::state::SharedState;

use super::{probe_file, Ffprobe, ProbeResult};

/// What probing a file writes to: the catalog, the events clients hear, and
/// the folder the pictures found inside the file are cached in.
#[derive(Clone)]
pub struct Probing {
    pub pool: Pool,
    pub ffprobe: Ffprobe,
    pub bus: Bus,
    pub images: PathBuf,
}

impl Probing {
    pub fn of(state: &SharedState) -> Self {
        Self {
            pool: state.db.clone(),
            ffprobe: state.ffprobe.clone(),
            bus: state.events.clone(),
            images: images_dir(&state.config.data_dir),
        }
    }
}

// `KROMA_PROBE_WORKERS` overrides.
fn probe_workers() -> usize {
    machine::allowed("KROMA_PROBE_WORKERS").unwrap_or_else(|| half(machine::cores()))
}

// Each ffprobe is a real process, and more at once starves interactive work on
// a small NAS.
fn half(cores: usize) -> usize {
    (cores / 2).clamp(2, 4)
}

const ANNOUNCED_EVERY: usize = 25;

/// ffprobe every file with `probed=0`, write the result, and emit live events so
/// clients fill in codec/HDR badges. Returns immediately; work runs on a small
/// pool of detached threads. A no-op when there are no unprobed files.
pub fn spawn_probe_pass(probing: Probing, activity: Activity) {
    thread::spawn(move || probe_what_is_left(&probing, &activity));
}

pub(super) fn probe_what_is_left(probing: &Probing, activity: &Activity) {
    match db::unprobed_files(&probing.pool) {
        Ok(files) if files.is_empty() => info!("phase-2 probe: nothing to probe (mtime cache hit)"),
        Ok(files) => run_probe_pass(probing, activity, &files),
        Err(e) => warn!(error = %e, "failed to list unprobed files; skipping probe pass"),
    }
}

// Each file is its id, its path and the item it belongs to.
fn run_probe_pass(probing: &Probing, activity: &Activity, files: &[(String, String, String)]) {
    let total = files.len();
    info!(files = total, "starting phase-2 background probing");
    activity::probe_started(activity, total);
    let done = AtomicUsize::new(0);
    share_out(files, probe_workers(), |(file_id, abs_path, item_id)| {
        if let Err(e) = probe_one(probing, file_id, abs_path, item_id) {
            warn!(file = %file_id, error = %e, "failed to store probe result");
        }
        let done = done.fetch_add(1, Ordering::Relaxed) + 1;
        activity::probe_progress(activity, done);
        if done.is_multiple_of(ANNOUNCED_EVERY) {
            probing
                .bus
                .publish(ServerEvent::ProbeProgress { done, total });
        }
    });
    activity::probe_completed(activity);
    info!(total, "phase-2 probing complete");
    let bus = &probing.bus;
    bus.publish(ServerEvent::ProbeProgress { done: total, total });
    bus.publish(ServerEvent::ProbeCompleted { total });
    bus.publish(ServerEvent::LibraryUpdated);
}

/// Store the stream columns (+ `probed=1`), the chapters and the pictures found
/// inside the file, derive intro/credits markers from the chapters, and emit
/// `ItemUpdated` when this is the item's first probed file. Shared by the
/// background probe pass and the `pipeline.probe` stage.
///
/// A probe a signal took writes nothing: the file keeps `probed = 0` so a later
/// pass reads it, rather than standing as a title with no streams for good.
pub fn probe_one(
    probing: &Probing,
    file_id: &str,
    abs_path: &str,
    item_id: &str,
) -> anyhow::Result<()> {
    let pool = &probing.pool;
    let first_for_item = db::item_has_probed_file(pool, item_id)
        .map(|has| !has)
        .unwrap_or(true);
    let Some(result) = probe_file(Path::new(abs_path), probing.ffprobe.is_available()) else {
        warn!(file = %file_id, "ffprobe was killed before it answered; leaving the file unprobed");
        return Ok(());
    };
    db::set_file_probe(pool, file_id, &file_probe(&result))?;
    chapters::store(pool, file_id, &result.chapters)?;
    art_embedded::keep(probing, Video::of(file_id, abs_path), &result.pictures)?;
    for (kind, start, end) in super::markers_from_chapters(&result.chapters, result.duration_ms) {
        let _ = db::set_marker(pool, item_id, kind, start, end, "chapters");
    }
    if first_for_item {
        probing.bus.publish(ServerEvent::ItemUpdated {
            id: item_id.to_string(),
        });
    }
    Ok(())
}

fn file_probe(result: &ProbeResult) -> FileProbe<'_> {
    FileProbe {
        duration_ms: result.duration_ms,
        video: result.video.as_ref(),
        audio: result.audio.as_ref(),
        audio_tracks: &result.audio_tracks,
        subtitles: &result.subtitles,
        unreadable: result.unreadable.as_deref(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::{seed_movie, test_state};

    fn events(
        rx: &mut tokio::sync::broadcast::Receiver<crate::infra::events::Envelope>,
    ) -> Vec<serde_json::Value> {
        std::iter::from_fn(|| rx.try_recv().ok())
            .map(|event| serde_json::from_str(event.payload_unrouted()).unwrap())
            .collect()
    }

    #[test]
    fn half_the_cores_probe_and_never_fewer_than_two_nor_more_than_four() {
        assert_eq!([1, 6, 8, 64].map(half), [2, 3, 4, 4]);
    }

    #[test]
    fn a_pass_says_how_far_it_is_every_twenty_five_files_and_when_it_ends() {
        let state = test_state();
        for n in 0..26 {
            seed_movie(&state, &format!("m{n}"));
        }
        let files = db::unprobed_files(&state.db).unwrap();
        let probing = Probing {
            ffprobe: Ffprobe::absent(),
            ..Probing::of(&state)
        };
        let mut rx = state.events.subscribe();

        run_probe_pass(&probing, &state.activity, &files);

        let progress: Vec<_> = events(&mut rx)
            .into_iter()
            .filter(|event| event["type"] == "probe.progress")
            .map(|event| event["done"].clone())
            .collect();
        let shown = activity::snapshot(&state.activity);
        assert_eq!(progress, [25, 26]);
        assert_eq!(
            (shown.probe_done, shown.probe_total, shown.phase),
            (26, 26, "ready")
        );
        assert!(db::unprobed_files(&state.db).unwrap().is_empty());
    }
}
