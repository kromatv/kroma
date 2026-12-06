//! Background job: populate intro/credits markers, one season at a time. It
//! always reads the chapter titles, and in `fingerprint` mode also decodes each
//! episode's opening and ending (`fingerprint`), finds what the season shares
//! (`season`), reads the picture of the endings that leaves in doubt
//! (`picture`) and reconciles them (`episode`). The decodes run on a bounded
//! pool that yields to live playback.
//!
//! Modes (`introDetection` setting): `off` (skip) · `chapters` (chapter pass only)
//! · `fingerprint` (both + compare).

use std::thread;

use anyhow::{Result, anyhow};

use super::decode::{EpData, Plan, Pool, parallel_decode};
use super::episode::{self, Decision};
use super::fingerprint::{self, WindowFp};
use super::picture::picture_credits;
use super::season::{self, Pick, Rules};
use crate::db;
use crate::model::{MarkerKind, MediaItem, Season};
use crate::services::jobs::JobContext;

/// Changes whenever detection finds something else in the same files, so the
/// pipeline reads every season again.
pub const DETECTION_VERSION: &str = "3";

// Deliberately low: fingerprinting competes with live playback IO. Playback
// always wins (the decode waits while anyone watches); this only bounds brief
// mid-decode overlap.
const MAX_WORKERS: usize = 3;

#[derive(Default, Clone, Copy)]
struct Found {
    intro: Option<(u64, u64)>,
    credits: Option<(u64, u64)>,
}

/// Detect intro/credits markers for ONE season, the unit of work of the pipeline
/// `markers` stage (see [`crate::services::pipeline`]). Reads the
/// `introDetection` setting on each call (a no-op when off), fingerprints the
/// season on a bounded internal pool that yields to live playback, and writes the
/// markers found. Returns how many it wrote; an episode that could not be decoded
/// keeps its markers and fails the season, so the pipeline tries it again.
pub fn detect_season(ctx: &JobContext, season: &Season) -> Result<usize> {
    let mode = ctx.state.settings.get_str("introDetection", "chapters");
    if mode == "off" {
        return Ok(0);
    }
    // Never more than a quarter of the cores: playback comes first.
    let workers = (thread::available_parallelism()
        .map(std::num::NonZeroUsize::get)
        .unwrap_or(4)
        / 4)
    .clamp(1, MAX_WORKERS);
    let plan = Plan {
        fingerprinting: mode == "fingerprint",
        pictures: mode == "fingerprint",
        ffprobe: ctx.state.ffprobe_available,
        workers,
    };
    process_season(ctx, season, plan)
}

fn process_season(ctx: &JobContext, season: &Season, plan: Plan) -> Result<usize> {
    let eps = playable(season);
    let plan = Plan {
        fingerprinting: plan.fingerprinting && eps.len() >= 2,
        ..plan
    };
    if plan.fingerprinting {
        ctx.info(format!(
            "S{}: fingerprinting {} episode(s)",
            season.number,
            eps.len()
        ));
    }
    let pool = Pool::new(ctx, plan.workers);
    let data = parallel_decode(&pool, &eps, plan);
    if ctx.cancelled() {
        return Ok(0);
    }
    let found = fingerprint_season(&data, plan);
    let pictures = picture_credits(&pool, &eps, &in_doubt(&data, &found, plan));
    let mut written = 0usize;
    for (((e, d), f), p) in eps.iter().zip(&data).zip(found).zip(pictures) {
        if d.error.is_none() {
            written += write_episode(ctx, e, decide(d, f, p))?;
        }
    }
    undecoded(&data).map_or(Ok(written), Err)
}

fn playable(season: &Season) -> Vec<&MediaItem> {
    season
        .episodes
        .iter()
        .filter(|e| e.abs_path.is_some() && e.duration_ms.unwrap_or(0) > 0)
        .collect()
}

fn fingerprint_season(data: &[EpData], plan: Plan) -> Vec<Found> {
    if !plan.fingerprinting {
        return vec![Found::default(); data.len()];
    }
    let intros = picks(data, |d| d.start.as_ref(), episode::intro_rules);
    let credits = picks(data, |d| d.end.as_ref(), episode::credits_rules);
    data.iter()
        .zip(intros.into_iter().zip(credits))
        .map(|(d, (intro, credits))| Found {
            intro: intro
                .zip(d.start.as_ref())
                .map(|(p, w)| episode::intro_ms(p, w)),
            credits: credits
                .zip(d.end.as_ref())
                .map(|(p, w)| episode::credits_ms(p, w)),
        })
        .collect()
}

fn picks(
    data: &[EpData],
    side: fn(&EpData) -> Option<&WindowFp>,
    rules: fn(f32, usize) -> Rules,
) -> Vec<Option<Pick>> {
    let present: Vec<(usize, &WindowFp)> = data
        .iter()
        .enumerate()
        .filter_map(|(i, d)| side(d).map(|w| (i, w)))
        .collect();
    let longest = present
        .iter()
        .map(|(_, w)| w.len_s as f32)
        .fold(0.0, f32::max);
    let prints: Vec<&[u32]> = present.iter().map(|(_, w)| w.data.as_slice()).collect();
    let found =
        season::shared_segments(&prints, fingerprint::item_s(), rules(longest, prints.len()));
    let mut out = vec![None; data.len()];
    for ((i, _), pick) in present.iter().zip(found) {
        out[*i] = pick;
    }
    out
}

fn in_doubt(data: &[EpData], found: &[Found], plan: Plan) -> Vec<Option<u64>> {
    data.iter()
        .zip(found)
        .map(|(d, f)| {
            let doubt = plan.pictures
                && d.error.is_none()
                && chapter(d, MarkerKind::Credits).is_none()
                && episode::credits_in_doubt(f.credits);
            d.duration_ms.filter(|_| doubt)
        })
        .collect()
}

fn chapter(d: &EpData, kind: MarkerKind) -> Option<(u64, u64)> {
    d.chapters
        .iter()
        .find(|(k, _, _)| *k == kind)
        .map(|(_, s, e)| (*s, *e))
}

fn decide(
    d: &EpData,
    found: Found,
    picture: Option<(u64, u64)>,
) -> [(MarkerKind, Option<Decision>); 2] {
    let intro = found.intro.map(|range| (range, "fingerprint"));
    let duration_ms = d.duration_ms.unwrap_or(0);
    let credits = episode::credits_with_picture(found.credits, picture, duration_ms);
    [
        (
            MarkerKind::Intro,
            episode::reconcile(MarkerKind::Intro, chapter(d, MarkerKind::Intro), intro),
        ),
        (
            MarkerKind::Credits,
            episode::reconcile(
                MarkerKind::Credits,
                chapter(d, MarkerKind::Credits),
                credits,
            ),
        ),
    ]
}

fn write_episode(
    ctx: &JobContext,
    e: &MediaItem,
    decisions: [(MarkerKind, Option<Decision>); 2],
) -> Result<usize> {
    let mut written = 0usize;
    for (kind, decision) in decisions {
        db::clear_detected_marker(&ctx.state.db, &e.id, kind)?;
        let Some(((start, end), source)) = decision else {
            continue;
        };
        db::set_marker(&ctx.state.db, &e.id, kind, start, end, source)?;
        ctx.info(format!(
            "  + {} {} {} ({source})",
            kind_label(kind),
            ep_label(e),
            rng((start, end))
        ));
        written += 1;
    }
    Ok(written)
}

fn undecoded(data: &[EpData]) -> Option<anyhow::Error> {
    let failed: Vec<&anyhow::Error> = data.iter().filter_map(|d| d.error.as_ref()).collect();
    let first = failed.first()?;
    Some(anyhow!(
        "{} of {} episode(s) could not be decoded, first: {first:#}",
        failed.len(),
        data.len()
    ))
}

fn kind_label(k: MarkerKind) -> &'static str {
    match k {
        MarkerKind::Intro => "intro",
        MarkerKind::Credits => "credits",
    }
}

fn fmt_ms(ms: u64) -> String {
    let secs = ms / 1000;
    format!("{}:{:02}", secs / 60, secs % 60)
}

fn rng((a, b): (u64, u64)) -> String {
    format!("{}–{}", fmt_ms(a), fmt_ms(b))
}

fn ep_label(e: &MediaItem) -> String {
    match (e.season, e.episode) {
        (Some(s), Some(ep)) => format!("S{s}E{ep}"),
        _ => e.title.clone(),
    }
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::*;
    use crate::services::markers::test_support::{episode_wav, melody};
    use crate::state::SharedState;
    use crate::test_support::{seed_show_episode, test_state};

    const COLD_OPENS_S: [f32; 3] = [4.0, 8.0, 12.0];
    const THEME_S: f32 = 20.0;
    const BODY_S: f32 = 90.0;
    const CREDITS_S: f32 = 25.0;

    fn set_mode(state: &SharedState, mode: &str) {
        use kroma_module_host::HostCtx as _;
        state.set_settings(std::collections::BTreeMap::from([(
            "introDetection".to_string(),
            serde_json::json!(mode),
        )]));
    }

    fn seed_episode(state: &SharedState, n: usize, path: &Path, duration_ms: u64) {
        let id = format!("ep-{n}");
        if n == 1 {
            seed_show_episode(state, "shw", &id);
        } else {
            state
                .db
                .get()
                .unwrap()
                .execute(
                    &format!(
                        "INSERT INTO items (id,kind,title,container,library,show_id,season,episode,added_at) \
                         VALUES ('{id}','episode','{id}','wav','lib-shows','shw',1,{n},'t')"
                    ),
                    [],
                )
                .unwrap();
        }
        state
            .db
            .get()
            .unwrap()
            .execute_batch(&format!(
                "UPDATE items SET abs_path = '{p}', duration_ms = {duration_ms} WHERE id = '{id}'; \
                 UPDATE files SET abs_path = '{p}' WHERE item_id = '{id}';",
                p = path.to_string_lossy()
            ))
            .unwrap();
    }

    fn seed_season(state: &SharedState, dir: &Path) -> Season {
        let theme = melody(1_000, THEME_S);
        let credits = melody(2_000, CREDITS_S);
        for (i, cold) in COLD_OPENS_S.iter().enumerate() {
            let path = dir.join(format!("ep-{}.wav", i + 1));
            let parts = [
                melody(i as u32, *cold),
                theme.clone(),
                melody(100 + i as u32, BODY_S),
                credits.clone(),
            ];
            let duration_ms = episode_wav(&path, &parts);
            seed_episode(state, i + 1, &path, duration_ms);
        }
        season_of(state)
    }

    fn season_of(state: &SharedState) -> Season {
        db::get_show(&state.db, "shw")
            .unwrap()
            .unwrap()
            .seasons
            .remove(0)
    }

    fn marker(state: &SharedState, id: &str, kind: &str) -> Option<(i64, i64, String)> {
        state
            .db
            .get()
            .unwrap()
            .query_row(
                &format!("SELECT start_ms, end_ms, source FROM markers WHERE item_id = '{id}' AND kind = '{kind}'"),
                [],
                |r| <(i64, i64, String)>::try_from(r),
            )
            .ok()
    }

    #[test]
    fn every_episode_gets_the_theme_its_season_shares_after_its_own_cold_open() {
        let state = test_state();
        let dir = kroma_testing::temp_dir("season-intro");
        set_mode(&state, "fingerprint");
        let season = seed_season(&state, dir.path());

        let written = detect_season(&JobContext::for_test(state.clone()), &season).unwrap();

        assert_eq!(written, 6);
        for (i, cold) in COLD_OPENS_S.iter().enumerate() {
            let (start, end, source) = marker(&state, &format!("ep-{}", i + 1), "intro").unwrap();
            assert!(
                (start - (cold * 1000.0) as i64).abs() <= 2_000,
                "ep {i}: {start}"
            );
            assert!(
                (end - ((cold + THEME_S) * 1000.0) as i64).abs() <= 2_000,
                "ep {i}: {end}"
            );
            assert_eq!(source, "fingerprint");
        }
    }

    #[test]
    fn the_credits_every_episode_ends_on_run_to_the_end_of_the_file() {
        let state = test_state();
        let dir = kroma_testing::temp_dir("season-credits");
        set_mode(&state, "fingerprint");
        let season = seed_season(&state, dir.path());

        detect_season(&JobContext::for_test(state.clone()), &season).unwrap();

        for (i, cold) in COLD_OPENS_S.iter().enumerate() {
            let credits_at = ((cold + THEME_S + BODY_S) * 1000.0) as i64;
            let (start, end, _) = marker(&state, &format!("ep-{}", i + 1), "credits").unwrap();
            assert!((start - credits_at).abs() <= 2_000, "ep {i}: {start}");
            assert!(
                (end - (credits_at + (CREDITS_S * 1000.0) as i64)).abs() <= 200,
                "ep {i}: {end}"
            );
        }
    }

    #[test]
    fn an_episode_that_cannot_be_decoded_fails_the_season_and_the_others_keep_their_markers() {
        let state = test_state();
        let dir = kroma_testing::temp_dir("season-broken");
        set_mode(&state, "fingerprint");
        seed_season(&state, dir.path());
        let broken = dir.path().join("ep-4.wav");
        std::fs::write(&broken, b"not audio").unwrap();
        seed_episode(&state, 4, &broken, 150_000);

        let err =
            detect_season(&JobContext::for_test(state.clone()), &season_of(&state)).unwrap_err();

        assert!(err.to_string().contains("1 of 4"), "{err:#}");
        assert!(marker(&state, "ep-1", "intro").is_some());
        assert!(marker(&state, "ep-4", "intro").is_none());
    }

    #[test]
    fn a_new_run_drops_what_an_older_detection_wrote_and_keeps_a_manual_marker() {
        let state = test_state();
        let dir = kroma_testing::temp_dir("season-rerun");
        let path = dir.path().join("ep-1.mkv");
        std::fs::write(&path, b"not really a video").unwrap();
        seed_episode(&state, 1, &path, 1_200_000);
        db::set_marker(
            &state.db,
            "ep-1",
            MarkerKind::Intro,
            0,
            600_000,
            "fingerprint",
        )
        .unwrap();
        db::set_marker(
            &state.db,
            "ep-1",
            MarkerKind::Credits,
            1_100_000,
            1_200_000,
            "manual",
        )
        .unwrap();
        set_mode(&state, "chapters");

        detect_season(&JobContext::for_test(state.clone()), &season_of(&state)).unwrap();

        assert_eq!(marker(&state, "ep-1", "intro"), None);
        assert_eq!(
            marker(&state, "ep-1", "credits").map(|m| m.2),
            Some("manual".to_string())
        );
    }

    #[test]
    fn detection_turned_off_writes_nothing() {
        let state = test_state();
        let dir = kroma_testing::temp_dir("season-off");
        set_mode(&state, "off");
        let season = seed_season(&state, dir.path());

        let written = detect_season(&JobContext::for_test(state), &season).unwrap();

        assert_eq!(written, 0);
    }
}
