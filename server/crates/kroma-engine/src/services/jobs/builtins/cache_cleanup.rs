//! `cache.cleanup`: reports the HLS segment cache footprint (trimmed live
//! elsewhere), deletes the downloads made for phones that never came for them
//! and the fingerprints of episodes whose season has not changed for long, and
//! enforces the `cacheLimit` budget on the poster/backdrop image cache, evicting
//! oldest-first.

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use super::prelude::*;
use crate::infra::folder_usage::FolderUsage;
use crate::infra::image::drop_copies;
use crate::services::image_cache::uploaded_pictures;
use crate::services::fingerprint::kept;
use crate::services::settings::{image_cache_limit_bytes, transcode_cache_limit_bytes};

pub(super) const SPEC: Builtin = Builtin {
    key: JobKey("cache.cleanup"),
    category: Category::Maintenance,
    schedule: Some("0 4 * * *"),
    triggers: &[],
    run,
};

pub(super) fn run(ctx: &JobContext) -> Result<()> {
    let data_dir = &ctx.state.config.data_dir;

    let limit = match transcode_cache_limit_bytes(&ctx.state.settings) {
        0 => "unlimited".to_string(),
        budget => human_bytes(budget),
    };
    ctx.info(format!(
        "HLS segment cache: {} / {limit} budget",
        human_bytes(ctx.state.hls.cache_bytes())
    ));

    let abandoned = ctx.state.downloads.prepared.clear_idle();
    ctx.info(format!("downloads made ahead: removed {abandoned} files"));

    let idle = kept::forget_idle(&data_dir.join(kept::FOLDER), SystemTime::now());
    ctx.info(format!("fingerprints of episodes: removed {idle} files"));

    enforce_image_limit(ctx, &data_dir.join("images"));
    ctx.state.image_cache.measure();
    Ok(())
}

fn enforce_image_limit(ctx: &JobContext, images: &Path) {
    let limit = image_cache_limit_bytes(&ctx.state.settings);
    if limit == 0 {
        ctx.info("the image cache has no limit: nothing to trim");
        return;
    }
    let used = FolderUsage::of(images).bytes;
    if used <= limit {
        ctx.info(format!(
            "image cache {} within limit {}",
            human_bytes(used),
            human_bytes(limit)
        ));
        return;
    }

    let Ok(protected) = uploaded_pictures(&ctx.state.db) else {
        ctx.info("image cache: could not read the referenced images, skipping the trim");
        return;
    };

    let enough = |left: u64| left <= limit || ctx.cancelled();
    let originals = used.saturating_sub(drop_copies(&ctx.state.config.data_dir));
    let (left, removed) = trim(oldest_first(images, &protected), originals, enough);
    ctx.info(format!(
        "image cache over limit ({} > {}): removed {removed} files, {} left",
        human_bytes(used),
        human_bytes(limit),
        human_bytes(left),
    ));
}

type Aged = (SystemTime, u64, PathBuf);

fn trim(files: Vec<Aged>, used: u64, enough: impl Fn(u64) -> bool) -> (u64, usize) {
    let (mut left, mut removed) = (used, 0);
    for (_, size, path) in files {
        if enough(left) {
            break;
        }
        if std::fs::remove_file(&path).is_ok() {
            left = left.saturating_sub(size);
            removed += 1;
        }
    }
    (left, removed)
}

fn oldest_first(images: &Path, protected: &HashSet<String>) -> Vec<Aged> {
    let mut files: Vec<_> = walkdir::WalkDir::new(images)
        .into_iter()
        .filter_map(std::result::Result::ok)
        .filter(|entry| entry.file_type().is_file())
        .filter(|entry| !protected.contains(entry.file_name().to_string_lossy().as_ref()))
        .filter_map(|entry| {
            let meta = entry.metadata().ok()?;
            Some((meta.modified().ok()?, meta.len(), entry.into_path()))
        })
        .collect();
    files.sort();
    files
}

fn human_bytes(bytes: u64) -> String {
    if bytes < 1024 {
        return format!("{bytes} B");
    }
    let (mut size, mut unit) = (bytes as f64 / 1024.0, "KB");
    for larger in ["MB", "GB", "TB"] {
        if size >= 1024.0 {
            (size, unit) = (size / 1024.0, larger);
        }
    }
    format!("{size:.1} {unit}")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;

    use crate::infra::image::put_beside_others;
    use crate::services::jobs::test_support::run_log;
    use crate::services::jobs::JobContext;
    use crate::state::SharedState;
    use crate::test_support::test_state;

    fn set(state: &SharedState, setting: &str, label: &str) {
        state.settings.set_patch(
            &state.db,
            BTreeMap::from([(setting.to_string(), serde_json::json!(label))]),
        );
    }

    fn set_limit(state: &SharedState, label: &str) {
        set(state, "cacheLimit", label);
    }

    #[test]
    fn a_file_that_cannot_be_removed_frees_nothing() {
        let gone = (SystemTime::now(), 5, PathBuf::from("/nowhere/poster.jpg"));

        assert_eq!(trim(vec![gone], 10, |_| false), (10, 0));
    }

    #[test]
    fn human_bytes_scales_units() {
        assert_eq!(human_bytes(0), "0 B");
        assert_eq!(human_bytes(512), "512 B");
        assert_eq!(human_bytes(1024), "1.0 KB");
        assert_eq!(human_bytes(1536), "1.5 KB");
        assert_eq!(human_bytes(1024 * 1024), "1.0 MB");
        assert_eq!(human_bytes(1_500_000_000), "1.4 GB");
        assert_eq!(human_bytes(3 << 50), "3072.0 TB");
    }

    // A sparse file: `len` bytes reported by metadata, near-zero bytes on disk -
    // exercises a multi-gigabyte cache without writing gigabytes.
    fn sparse(path: &std::path::Path, len: u64, mtime_rank: u64) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        let f = std::fs::File::create(path).unwrap();
        f.set_len(len).unwrap();
        drop(f);
        let when = std::time::SystemTime::UNIX_EPOCH + std::time::Duration::from_secs(mtime_rank);
        let f = std::fs::File::options().write(true).open(path).unwrap();
        f.set_times(std::fs::FileTimes::new().set_modified(when))
            .unwrap();
    }

    fn images_dir(state: &crate::state::SharedState) -> std::path::PathBuf {
        let dir = state.config.data_dir.join("images");
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn names(dir: &std::path::Path) -> Vec<String> {
        let mut v: Vec<String> = std::fs::read_dir(dir)
            .unwrap()
            .filter_map(Result::ok)
            .filter(|e| e.file_type().map(|t| t.is_file()).unwrap_or(false))
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .collect();
        v.sort();
        v
    }

    const GB: u64 = 1_000_000_000;

    #[test]
    fn an_unlimited_label_trims_nothing() {
        let state = test_state();
        set_limit(&state, "Illimité");
        let images = images_dir(&state);
        sparse(&images.join("a.jpg"), 5 * GB, 1);

        enforce_image_limit(&JobContext::for_test(state.clone()), &images);
        assert_eq!(names(&images), vec!["a.jpg"]);
    }

    #[test]
    fn the_log_says_when_the_segment_cache_has_no_limit() {
        let state = test_state();
        set(&state, "transcodeCacheLimit", "Illimité");

        run(&JobContext::for_test(state.clone())).unwrap();

        let log = run_log(&state);
        assert!(log[0].ends_with("0 B / unlimited budget"), "{log:?}");
    }

    #[test]
    fn a_cache_within_budget_is_left_alone() {
        let state = test_state();
        set_limit(&state, "80 Go");
        let images = images_dir(&state);
        sparse(&images.join("a.jpg"), 1024, 1);

        enforce_image_limit(&JobContext::for_test(state.clone()), &images);
        assert_eq!(names(&images), vec!["a.jpg"]);
    }

    #[test]
    fn a_cache_the_database_can_no_longer_vouch_for_is_left_whole() {
        let state = test_state();
        set_limit(&state, "2 Go");
        let ctx = JobContext::for_test(state.clone());
        let root = kroma_testing::temp_dir("cache-nodb");
        let images = root.path().join("images");
        sparse(&images.join("old.jpg"), 3 * GB, 1);

        let held: Vec<_> = (0..16).map(|_| state.db.get().unwrap()).collect();
        std::fs::remove_dir_all(&state.config.data_dir).unwrap();

        enforce_image_limit(&ctx, &images);

        assert_eq!(
            names(&images),
            vec!["old.jpg"],
            "an avatar could have been among them"
        );
        drop(held);
    }

    #[test]
    fn over_budget_evicts_the_oldest_first() {
        let state = test_state();
        set_limit(&state, "2 Go");
        let images = images_dir(&state);
        sparse(&images.join("old.jpg"), 1500 * 1_000_000, 1);
        sparse(&images.join("new.jpg"), 1500 * 1_000_000, 9);

        enforce_image_limit(&JobContext::for_test(state.clone()), &images);
        assert_eq!(names(&images), vec!["new.jpg"]);
    }

    #[test]
    fn the_copies_of_the_pictures_go_before_any_original() {
        let state = test_state();
        set_limit(&state, "1 Go");
        let images = images_dir(&state);
        let small = images.join("small.webp");
        sparse(&images.join("poster.jpg"), GB, 1);
        sparse(&small, 100, 9);
        put_beside_others(&state.config.data_dir, &small);
        std::fs::remove_file(small).unwrap();

        enforce_image_limit(&JobContext::for_test(state.clone()), &images);

        assert_eq!(names(&images), vec!["poster.jpg"]);
    }

    #[test]
    fn a_trim_stops_at_the_limit_and_a_cache_that_is_at_it_is_not_trimmed() {
        let state = test_state();
        set_limit(&state, "1 Go");
        let images = images_dir(&state);
        sparse(&images.join("old.jpg"), GB, 1);
        sparse(&images.join("new.jpg"), GB, 9);

        for _ in 0..2 {
            enforce_image_limit(&JobContext::for_test(state.clone()), &images);
        }

        let log = run_log(&state);
        assert_eq!(names(&images), vec!["new.jpg"]);
        assert!(log[0].contains("removed 1 files"), "{log:?}");
        assert!(log[1].contains("within limit"), "{log:?}");
    }

    #[test]
    fn never_evicts_an_avatar_an_account_still_references() {
        let state = test_state();
        set_limit(&state, "1 Go");
        let images = images_dir(&state);
        sparse(&images.join("avatar.png"), 1500 * 1_000_000, 1);
        sparse(&images.join("poster.jpg"), 1500 * 1_000_000, 9);

        let user = kroma_db::create_user(&state.db, "a@b.c", "A", "h", &[]).unwrap();
        crate::db::set_user_avatar(&state.db, &user.id, Some("/images/avatar.png")).unwrap();

        enforce_image_limit(&JobContext::for_test(state.clone()), &images);
        assert_eq!(names(&images), vec!["avatar.png"]);
    }

    #[test]
    fn never_evicts_a_picture_an_admin_chose_for_a_title() {
        let state = test_state();
        set_limit(&state, "1 Go");
        let images = images_dir(&state);
        sparse(&images.join("chosen-a.webp"), 1500 * 1_000_000, 1);
        sparse(&images.join("poster.jpg"), 1500 * 1_000_000, 9);
        let slot = crate::db::art_chosen::Slot {
            kind: "item",
            id: "m1",
            role: "poster",
        };
        crate::db::art_chosen::choose(&state.db, slot, "/api/images/chosen-a.webp").unwrap();

        enforce_image_limit(&JobContext::for_test(state.clone()), &images);

        assert_eq!(names(&images), vec!["chosen-a.webp"]);
    }

    #[test]
    fn a_protected_set_that_could_not_be_read_whole_trims_nothing() {
        let state = test_state();
        set_limit(&state, "1 Go");
        let images = images_dir(&state);
        sparse(&images.join("avatar.png"), 1500 * 1_000_000, 1);
        sparse(&images.join("poster.jpg"), 1500 * 1_000_000, 9);
        state.db.execute("DROP TABLE users", []).unwrap();

        enforce_image_limit(&JobContext::for_test(state.clone()), &images);
        assert_eq!(names(&images), vec!["avatar.png", "poster.jpg"]);
    }

    #[test]
    fn stops_trimming_when_cancelled() {
        let state = test_state();
        set_limit(&state, "1 Go");
        let images = images_dir(&state);
        sparse(&images.join("a.jpg"), 1500 * 1_000_000, 1);
        sparse(&images.join("b.jpg"), 1500 * 1_000_000, 2);

        enforce_image_limit(&JobContext::cancelled_for_test(state.clone()), &images);
        assert_eq!(names(&images), vec!["a.jpg", "b.jpg"]);
    }

    #[test]
    fn a_download_no_phone_came_for_goes_after_a_day() {
        let state = test_state();
        let offline = state.config.data_dir.join("offline");
        sparse(&offline.join("abandoned.mp4"), 1024, 1);
        std::fs::write(offline.join("wanted.mp4"), b"a film").unwrap();

        run(&JobContext::for_test(state.clone())).unwrap();

        assert_eq!(names(&offline), vec!["wanted.mp4"]);
    }

    #[test]
    fn a_fingerprint_no_season_asks_for_any_more_goes() {
        let state = test_state();
        let fingerprints = state.config.data_dir.join(kept::FOLDER);
        sparse(&fingerprints.join("old.start"), 1024, 1);
        std::fs::write(fingerprints.join("new.start"), b"heard today").unwrap();

        run(&JobContext::for_test(state.clone())).unwrap();

        assert_eq!(names(&fingerprints), vec!["new.start"]);
    }

    #[test]
    fn the_job_leaves_a_measure_of_what_the_cache_holds() {
        let state = test_state();
        set_limit(&state, "80 Go");
        sparse(&images_dir(&state).join("a.jpg"), 1024, 1);

        run(&JobContext::for_test(state.clone())).unwrap();

        let held = state.image_cache.usage().unwrap();
        assert_eq!((held.files, held.bytes), (1, 1024));
    }
}
