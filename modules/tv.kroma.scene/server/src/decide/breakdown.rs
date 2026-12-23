use serde_json::{json, Value};

use super::{Evaluation, MatchedFormat};
use crate::{Params, ScoreLine};

pub(super) fn breakdown(evaluation: &Evaluation, episode_count: u32) -> Vec<ScoreLine> {
    let mut lines = vec![quality_line(evaluation)];
    lines.extend(evaluation.formats.iter().map(format_line));
    lines.extend(revision_line(evaluation.revision));
    lines.extend(season_pack_line(episode_count));
    lines
}

fn quality_line(evaluation: &Evaluation) -> ScoreLine {
    let quality = evaluation.quality.id();
    ScoreLine {
        rule: "quality".into(),
        delta: evaluation.quality_rank.unwrap_or(0) as i32,
        note: quality.into(),
        params: param("quality", json!(quality)),
    }
}

fn format_line(format: &MatchedFormat) -> ScoreLine {
    ScoreLine {
        rule: "format".into(),
        delta: format.score,
        note: format.name.clone(),
        params: param("format", json!(format.name)),
    }
}

fn revision_line(revision: u32) -> Option<ScoreLine> {
    (revision > 1).then(|| ScoreLine {
        rule: "revision".into(),
        delta: (revision - 1) as i32,
        note: format!("v{revision}"),
        params: param("revision", json!(revision)),
    })
}

fn season_pack_line(episodes: u32) -> Option<ScoreLine> {
    (episodes > 1).then(|| ScoreLine {
        rule: "season-pack".into(),
        delta: episodes as i32,
        note: format!("{episodes} episodes"),
        params: param("episodes", json!(episodes)),
    })
}

fn param(key: &str, value: Value) -> Params {
    [(key.to_string(), value)].into_iter().collect()
}
