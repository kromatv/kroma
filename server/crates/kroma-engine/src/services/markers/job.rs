//! Background job: populate intro/credits markers, one season at a time. It
//! always reads the chapter titles, and in `fingerprint` mode also decodes each
//! episode's opening and ending (`fingerprint`), finds what the season shares
//! (`season`), reads the picture of the endings that leaves in doubt
//! (`picture`) and reconciles them (`episode`). The decodes run on a bounded
//! pool that yields to live playback.
//!
//! Modes (`introDetection` setting): `off` (skip) · `chapters` (chapter pass only)
//! · `fingerprint` (both + compare).

use anyhow::{Result, anyhow, ensure};
use kroma_media::machine;

use super::decode::{EpData, Plan, Pool, parallel_decode};
use super::episode::{self, Decision};
use super::fmt_ms;
use super::picture::picture_credits;
use super::season::{self, Pick, Rules};
use crate::db;
use crate::model::{MarkerKind, MediaItem, Season};
use crate::services::fingerprint::{self, WindowFp};
use crate::services::jobs::JobContext;
use crate::services::video_engine::offered;

/// Changes whenever detection finds something else in the same files, so the
/// pipeline reads every season again.
pub const DETECTION_VERSION: &str = "4";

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
/// keeps its markers and fails the season, so the pipeline tries it again, and a
/// run cancelled before the end writes none and says so.
pub fn detect_season(ctx: &JobContext, season: &Season) -> Result<usize> {
    let mode = ctx.state.settings.get_str("introDetection");
    if mode == "off" {
        return Ok(0);
    }
    let eps = playable(season);
    let plan = Plan {
        fingerprinting: mode == "fingerprint" && eps.len() >= 2,
        pictures: mode == "fingerprint",
        ffprobe: ctx.state.ffprobe.is_available(),
        engine: offered(&ctx.state),
        workers: workers(machine::cores()),
    };
    if plan.fingerprinting {
        ctx.info(format!(
            "S{}: fingerprinting {} episode(s)",
            season.number,
            eps.len()
        ));
    }
    detect(ctx, &eps, plan)
}

// Never more than a quarter of the cores: playback comes first.
fn workers(cores: usize) -> usize {
    (cores / 4).clamp(1, MAX_WORKERS)
}

fn detect(ctx: &JobContext, eps: &[&MediaItem], plan: Plan) -> Result<usize> {
    let pool = Pool::new(ctx, plan.workers);
    let data = parallel_decode(&pool, eps, plan);
    ensure!(!ctx.cancelled(), "cancelled");
    let found = fingerprint_season(&data, plan);
    let pictures = picture_credits(&pool, eps, &in_doubt(&data, &found, plan));
    ensure!(!ctx.cancelled(), "cancelled");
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
        .filter(|e| e.abs_path.is_some() && !matches!(e.duration_ms, None | Some(0)))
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
            doubt.then_some(d.duration_ms)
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
    let credits = episode::credits_with_picture(found.credits, picture, d.duration_ms);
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

fn rng((a, b): (u64, u64)) -> String {
    format!("{}–{}", fmt_ms(a), fmt_ms(b))
}

fn ep_label(e: &MediaItem) -> String {
    let code = e.season.zip(e.episode).map(|(s, ep)| format!("S{s}E{ep}"));
    code.unwrap_or_else(|| e.title.clone())
}

#[cfg(test)]
mod tests;
