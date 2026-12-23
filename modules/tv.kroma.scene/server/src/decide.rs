mod breakdown;
mod rank;
mod size;

use serde::{Deserialize, Serialize};
use serde_json::json;

pub use self::rank::rank;

use self::breakdown::breakdown;
use self::size::Budget;
use crate::shape::{check_shape, reject};
use crate::terms::check_terms;
use crate::{
    Candidate, Facts, FormatSet, Language, ParsedRelease, Quality, QualityProfile, Reject,
    ScoreLine, Sizes, Target,
};

/// The rules one decision is made under.
#[derive(Debug, Clone, Copy)]
pub struct Rules<'a> {
    pub profile: &'a QualityProfile,
    pub formats: &'a FormatSet,
    pub sizes: &'a Sizes,
}

/// What a release is asked to fill. `runtime_minutes` is one episode's (or the
/// film's) when the metadata knows it, and `original` the title's own language.
#[derive(Debug, Clone, Copy)]
pub struct Query<'a> {
    pub target: Target,
    pub runtime_minutes: Option<u32>,
    pub original: Option<&'a Language>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchedFormat {
    pub id: String,
    pub name: String,
    pub score: i32,
}

/// How a profile sees one release or one file. `quality_rank` is `None` when
/// the profile does not allow its quality.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Evaluation {
    pub quality: Quality,
    pub quality_rank: Option<u32>,
    pub formats: Vec<MatchedFormat>,
    pub format_score: i32,
    pub revision: u32,
}

/// A release that passed every rule, with what ranks it against the others.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Judged {
    pub evaluation: Evaluation,
    pub preferred_protocol: bool,
    pub seeders: Option<u32>,
    pub indexer_priority: i32,
    pub episode_count: u32,
    pub size_bytes: Option<u64>,
    pub preferred_bytes: Option<u64>,
    pub breakdown: Vec<ScoreLine>,
}

impl Judged {
    pub fn score(&self) -> i32 {
        self.evaluation.format_score
    }
}

pub fn evaluate(facts: &Facts, original: Option<&Language>, rules: &Rules) -> Evaluation {
    let quality = facts.quality();
    let formats: Vec<MatchedFormat> = rules
        .formats
        .matching(facts, original)
        .into_iter()
        .map(|format| MatchedFormat {
            id: format.id.clone(),
            name: format.name.clone(),
            score: rules.profile.score_of(&format.id),
        })
        .collect();
    Evaluation {
        quality,
        quality_rank: rules.profile.rank(quality),
        format_score: formats.iter().map(|format| format.score).sum(),
        formats,
        revision: facts.revision,
    }
}

/// Refuses a release with the first rule it breaks, or says how it ranks.
pub fn judge(
    parsed: &ParsedRelease,
    facts: &Facts,
    candidate: &Candidate,
    query: &Query,
    rules: &Rules,
) -> Result<Judged, Reject> {
    let profile = rules.profile;
    check_shape(parsed, &query.target)?;
    check_terms(profile, &facts.name)?;
    let evaluation = evaluate(facts, query.original, rules);
    check_evaluation(&evaluation, profile)?;
    check_seeders(candidate.seeders, profile)?;
    let budget = Budget::of(query, parsed);
    let preferred_bytes =
        budget.check_size(candidate.size_bytes, evaluation.quality, rules.sizes)?;
    Ok(Judged {
        preferred_protocol: prefers(profile, candidate.protocol),
        seeders: candidate.seeders,
        indexer_priority: candidate.indexer_priority,
        episode_count: budget.episodes,
        size_bytes: candidate.size_bytes,
        preferred_bytes,
        breakdown: breakdown(&evaluation, budget.episodes),
        evaluation,
    })
}

fn prefers(profile: &QualityProfile, protocol: &str) -> bool {
    !profile.preferred_protocol.is_empty() && protocol == profile.preferred_protocol
}

fn check_evaluation(evaluation: &Evaluation, profile: &QualityProfile) -> Result<(), Reject> {
    if evaluation.quality_rank.is_none() {
        return Err(reject(
            "quality",
            format!("{} is not allowed", evaluation.quality.id()),
            [("quality", json!(evaluation.quality.id()))],
        ));
    }
    if evaluation.format_score < profile.min_format_score {
        return Err(reject(
            "format-score",
            format!("{} < {}", evaluation.format_score, profile.min_format_score),
            [
                ("have", json!(evaluation.format_score)),
                ("need", json!(profile.min_format_score)),
            ],
        ));
    }
    Ok(())
}

fn check_seeders(seeders: Option<u32>, profile: &QualityProfile) -> Result<(), Reject> {
    match seeders.filter(|have| *have < profile.min_seeders) {
        Some(have) => Err(reject(
            "seeders",
            format!("{have} < {}", profile.min_seeders),
            [("have", json!(have)), ("need", json!(profile.min_seeders))],
        )),
        None => Ok(()),
    }
}
