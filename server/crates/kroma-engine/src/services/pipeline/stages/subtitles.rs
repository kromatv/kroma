//! Pipeline stage `subtitles`: pre-extract every embedded text subtitle track to
//! its WebVTT cache, one ffmpeg pass per file. Image subs (PGS/VobSub) are bitmap
//! and cannot become text, so an item with only image subs is never enumerated.

use anyhow::{anyhow, Result};
use kroma_media::subtitles::Reading;

use crate::infra::subtitles;
use crate::services::jobs::{JobContext, JobKey, Trigger};
use crate::services::video_engine;
use crate::state::SharedState;

use super::common::stage;

// Chained after `storyboard` rather than firing on the same library change, so the
// CPU-heavy stages run one after another instead of all at once.
stage! {
    short: "subtitles",
    subject_kind: "item",
    concurrency: 2,
    pause_for_playback: true,
    schedule: Some("0 3 * * *"),
    triggers: &[Trigger::AfterJob(JobKey("pipeline.storyboard"))],
}

// Signed by the file's `mtime:size` so a replaced file re-extracts.
fn enumerate(state: &SharedState) -> Result<Vec<(String, String)>> {
    let items = crate::db::list_items(&state.db, None)?;
    let sigs = super::FileSigs::recorded(state)?;
    Ok(items
        .into_iter()
        .filter_map(|i| {
            let abs = i.abs_path.as_deref()?;
            if !i
                .subtitles
                .iter()
                .any(|s| kroma_media::subtitles::is_text_codec(&s.codec))
            {
                return None;
            }
            Some((i.id, sigs.of(abs)))
        })
        .collect())
}

fn process(ctx: &JobContext, item_id: &str) -> Result<()> {
    let item = crate::db::get_item(&ctx.state.db, item_id)?
        .ok_or_else(|| anyhow!("item {item_id} no longer exists"))?;
    let Some(abs) = item.abs_path.as_deref() else {
        return Ok(()); // no backing file: nothing to extract
    };
    // The per-file lock dedupes against the on-demand endpoint and the playback
    // pre-warm; the cancel closure kills an in-flight ffmpeg pass at the next
    // poll tick instead of running out the full timeout.
    let data_dir = &ctx.state.config.data_dir;
    let reading = Reading {
        engine: video_engine::offered(&ctx.state),
        cancel: &|| ctx.cancelled(),
    };
    subtitles::extract_pending_locked((data_dir, abs), &item.subtitles, &reading)
        .map_err(|e| anyhow!(e))
}

#[cfg(test)]
mod tests {
    use std::path::{Path, PathBuf};
    use std::process::Command;

    use super::*;
    use crate::domain::flags::{Audience, Flag};
    use crate::services::flags;
    use crate::services::jobs::JobContext;
    use crate::state::SharedState;
    use crate::test_support;

    fn set_subs(state: &SharedState, item_id: &str, subs_json: &str) {
        for table in ["items", "files"] {
            let key = if table == "items" { "id" } else { "item_id" };
            state.sql(&format!(
                "UPDATE {table} SET subtitles = '{subs_json}' WHERE {key} = '{item_id}'"
            ));
        }
    }

    fn subjects(state: &SharedState) -> Vec<String> {
        enumerate(state)
            .unwrap()
            .into_iter()
            .map(|(id, _)| id)
            .collect()
    }

    #[test]
    fn an_item_with_a_text_track_is_a_subject() {
        let state = test_support::test_state();
        test_support::seed_movie(&state, "m1");
        set_subs(&state, "m1", r#"[{"codec":"subrip","language":"eng"}]"#);

        assert!(subjects(&state).contains(&"m1".to_string()));
    }

    #[test]
    fn an_item_with_no_subtitles_at_all_is_not_a_subject() {
        let state = test_support::test_state();
        test_support::seed_movie(&state, "m2");

        assert!(!subjects(&state).contains(&"m2".to_string()));
    }

    #[test]
    fn an_item_with_only_image_subtitles_is_not_a_subject() {
        let state = test_support::test_state();
        test_support::seed_movie(&state, "m3");
        set_subs(
            &state,
            "m3",
            r#"[{"codec":"hdmv_pgs_subtitle"},{"codec":"dvd_subtitle"}]"#,
        );

        assert!(!subjects(&state).contains(&"m3".to_string()));
    }

    #[test]
    fn one_text_track_among_image_ones_is_enough() {
        let state = test_support::test_state();
        test_support::seed_movie(&state, "m4");
        set_subs(
            &state,
            "m4",
            r#"[{"codec":"hdmv_pgs_subtitle"},{"codec":"ass"}]"#,
        );

        assert!(subjects(&state).contains(&"m4".to_string()));
    }

    #[test]
    fn an_item_whose_file_is_gone_is_not_a_subject_even_with_text_tracks() {
        let state = test_support::test_state();
        test_support::seed_movie(&state, "m7");
        set_subs(&state, "m7", r#"[{"codec":"subrip"}]"#);
        state
            .db
            .execute("UPDATE items SET abs_path = NULL WHERE id = 'm7'", [])
            .unwrap();
        state
            .db
            .execute("DELETE FROM files WHERE item_id = 'm7'", [])
            .unwrap();

        assert!(!subjects(&state).contains(&"m7".to_string()));
    }

    #[test]
    fn a_subject_is_signed_by_its_file_so_a_replacement_re_extracts() {
        let state = test_support::test_state();
        test_support::seed_movie(&state, "m5");
        set_subs(&state, "m5", r#"[{"codec":"subrip"}]"#);

        let sig = enumerate(&state)
            .unwrap()
            .into_iter()
            .find(|(id, _)| id == "m5")
            .map(|(_, sig)| sig)
            .expect("m5 is a subject");
        // The seeded path is not on disk.
        assert_eq!(sig, crate::db::pipeline::UNREADABLE_SIG);
    }

    #[test]
    fn an_item_deleted_mid_pass_fails_by_name_rather_than_silently() {
        let state = test_support::test_state();
        let ctx = JobContext::for_test(state);
        let err = process(&ctx, "ghost").unwrap_err().to_string();
        assert!(err.contains("ghost"), "{err}");
    }

    #[test]
    fn an_item_with_no_backing_file_is_a_no_op() {
        let state = test_support::test_state();
        test_support::seed_movie(&state, "m6");
        state
            .db
            .execute("UPDATE items SET abs_path = NULL WHERE id = 'm6'", [])
            .unwrap();
        state
            .db
            .execute("DELETE FROM files WHERE item_id = 'm6'", [])
            .unwrap();

        let ctx = JobContext::for_test(state);
        assert!(process(&ctx, "m6").is_ok());
    }

    #[test]
    fn a_subject_whose_mount_is_offline_fails_its_task_rather_than_passing_quietly() {
        let state = test_support::test_state();
        test_support::seed_movie(&state, "m8");
        set_subs(&state, "m8", r#"[{"codec":"subrip","language":"eng"}]"#);

        let err = process(&JobContext::for_test(state), "m8").unwrap_err();
        assert!(err.to_string().contains("unavailable"), "{err}");
    }

    fn film_with_a_line(dir: &Path) -> PathBuf {
        let (srt, film) = (dir.join("line.srt"), dir.join("film.mkv"));
        std::fs::write(&srt, "1\n00:00:01,000 --> 00:00:02,000\nBonjour\n").unwrap();
        let ran = Command::new("ffmpeg")
            .args(["-v", "error", "-nostdin"])
            .args(kroma_media::input::file(&srt))
            .args(["-c:s", "srt"])
            .arg(&film)
            .status()
            .expect("run ffmpeg");
        assert!(ran.success());
        film
    }

    #[test]
    fn the_lines_of_a_film_are_written_by_kv1_once_anybody_has_it() {
        let state = test_support::test_state();
        flags::choose(&state, Flag::Kv1, &Audience::Everyone);
        test_support::seed_movie(&state, "m9");
        set_subs(&state, "m9", r#"[{"codec":"subrip","language":"fre"}]"#);
        let dir = kroma_testing::temp_dir("stage-subtitles");
        let film = film_with_a_line(dir.path()).to_string_lossy().into_owned();
        for table in ["items", "files"] {
            state.sql(&format!("UPDATE {table} SET abs_path = '{film}'"));
        }

        process(&JobContext::for_test(state.clone()), "m9").unwrap();

        let vtt = subtitles::cache_path(&state.config.data_dir, &film, 0);
        assert!(std::fs::read_to_string(vtt).unwrap().contains("Bonjour"));
    }
}
