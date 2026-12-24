//! Raw TMDB `credits` / `created_by` / company JSON shapes and the JSON->domain
//! mappers shared by the two TMDB adapters: the core's library enrichment and
//! [`super::discover`] (the request flow's window onto the outside catalog). Both
//! parse the same blocks into the same [`CastMember`] / [`CrewMember`] shapes, so
//! the shapes and mappers live here once.

use std::collections::HashSet;

use serde::Deserialize;

use crate::model::metadata::{CastMember, CrewMember};

use super::IMG;

// TMDB crew jobs we surface, ranked; anything else (gaffer, editor, …) is dropped.
pub const KEY_CREW_JOBS: &[&str] = &["Director", "Creator", "Writer", "Screenplay", "Story"];

/// The most studios [`studios_of`] keeps.
pub const MAX_STUDIOS: usize = 3;

/// The appended `credits` block cast + crew.
#[derive(Debug, Default, Deserialize)]
pub struct RawCredits {
    #[serde(default)]
    pub cast: Vec<RawCast>,
    #[serde(default)]
    pub crew: Vec<RawCrew>,
}

#[derive(Debug, Deserialize)]
pub struct RawCast {
    #[serde(default)]
    pub id: Option<u64>,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub character: Option<String>,
    #[serde(default)]
    pub profile_path: Option<String>,
    #[serde(default)]
    pub order: Option<u32>,
}

#[derive(Debug, Deserialize)]
pub struct RawCrew {
    #[serde(default)]
    pub id: Option<u64>,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub job: String,
    #[serde(default)]
    pub profile_path: Option<String>,
}

/// TV `created_by` block (top-level on series details) the show's creators.
#[derive(Debug, Deserialize)]
pub struct RawCreatedBy {
    #[serde(default)]
    pub id: Option<u64>,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub profile_path: Option<String>,
}

/// One entry of a detail's `production_companies` or `networks`.
#[derive(Debug, Deserialize)]
pub struct Company {
    #[serde(default)]
    pub name: String,
}

/// A show's networks when it has any, its production companies otherwise,
/// named and capped at [`MAX_STUDIOS`].
pub fn studios_of(companies: Vec<Company>, networks: Vec<Company>) -> Vec<String> {
    let made_by = if networks.is_empty() {
        companies
    } else {
        networks
    };
    made_by
        .into_iter()
        .map(|company| company.name)
        .filter(|name| !name.trim().is_empty())
        .take(MAX_STUDIOS)
        .collect()
}

/// A text TMDB gives, `None` where it is empty.
pub(super) fn filled(text: Option<String>) -> Option<String> {
    text.filter(|text| !text.is_empty())
}

/// A score out of ten, `None` where nobody voted.
pub(super) fn voted(average: Option<f32>) -> Option<f32> {
    average.filter(|score| *score > 0.0)
}

/// A length in minutes, `None` where TMDB does not know it.
pub(super) fn timed(minutes: Option<u32>) -> Option<u32> {
    minutes.filter(|minutes| *minutes > 0)
}

/// The top-billed cast, the `max_cast` first by TMDB's `order`, whoever has a
/// name.
pub fn build_cast(mut raw: Vec<RawCast>, max_cast: usize) -> Vec<CastMember> {
    raw.retain(|m| !m.name.is_empty());
    raw.sort_by_key(|m| m.order.unwrap_or(u32::MAX));
    raw.into_iter()
        .take(max_cast)
        .map(|m| CastMember {
            name: m.name,
            tmdb_id: m.id,
            character: filled(m.character),
            profile_url: portrait(m.profile_path),
        })
        .collect()
}

fn portrait(path: Option<String>) -> Option<String> {
    filled(path).map(|p| format!("{IMG}/w342{p}"))
}

/// The authorship crew: only [`KEY_CREW_JOBS`], directors and creators first,
/// one row per person (the most senior role wins), capped at `max_crew`. A TV
/// series has no crew "Director": the people in `created_by` are its creators.
pub fn build_crew(
    mut crew: Vec<RawCrew>,
    created_by: Vec<RawCreatedBy>,
    max_crew: usize,
) -> Vec<CrewMember> {
    crew.extend(created_by.into_iter().map(RawCrew::from));
    crew.retain(|m| !m.name.is_empty() && rank_of(m) < KEY_CREW_JOBS.len());
    crew.sort_by_key(rank_of);
    let mut seen = HashSet::new();
    crew.into_iter()
        .filter(|m| seen.insert(m.name.clone()))
        .take(max_crew)
        .map(|m| CrewMember {
            name: m.name,
            tmdb_id: m.id,
            job: m.job,
            profile_url: portrait(m.profile_path),
        })
        .collect()
}

fn rank_of(member: &RawCrew) -> usize {
    KEY_CREW_JOBS
        .iter()
        .position(|job| *job == member.job)
        .unwrap_or(KEY_CREW_JOBS.len())
}

impl From<RawCreatedBy> for RawCrew {
    fn from(creator: RawCreatedBy) -> Self {
        Self {
            id: creator.id,
            name: creator.name,
            job: "Creator".into(),
            profile_path: creator.profile_path,
        }
    }
}
