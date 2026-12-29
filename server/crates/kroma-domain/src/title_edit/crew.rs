use std::collections::HashSet;

use serde::{Deserialize, Serialize};

use super::text::{cut, kept, within};
use super::{CREW_MAX, PERSON_MAX, ROLE_MAX};
use crate::metadata::CrewMember;

const DIRECTING: [&str; 2] = ["Director", "Creator"];

/// One person who made a title without directing it or playing in it, as a
/// person or a `.nfo` file writes them.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CrewCredit {
    pub name: String,
    /// What they did, under the name TMDB gives the job (`Writer`,
    /// `Producer`) when it has one.
    #[serde(default)]
    pub job: String,
}

pub(super) fn listed(crew: Option<Vec<CrewCredit>>) -> Option<Vec<CrewCredit>> {
    let mut seen = HashSet::new();
    let crew: Vec<CrewCredit> = crew
        .into_iter()
        .flatten()
        .filter_map(tidied)
        .filter(|credit| seen.insert((credit.name.to_lowercase(), credit.job.to_lowercase())))
        .collect();
    (!crew.is_empty()).then_some(crew)
}

fn tidied(credit: CrewCredit) -> Option<CrewCredit> {
    Some(CrewCredit {
        name: kept(Some(credit.name))?,
        job: credit.job.trim().to_string(),
    })
}

pub(super) fn clipped(crew: Option<Vec<CrewCredit>>) -> Option<Vec<CrewCredit>> {
    let cut_short = |credit: CrewCredit| CrewCredit {
        name: cut(credit.name, PERSON_MAX),
        job: cut(credit.job, ROLE_MAX),
    };
    crew.map(|crew| crew.into_iter().take(CREW_MAX).map(cut_short).collect())
}

pub(super) fn fits(crew: Option<&[CrewCredit]>) -> bool {
    let crew = crew.unwrap_or_default();
    crew.len() <= CREW_MAX
        && crew
            .iter()
            .all(|credit| within(&credit.name, PERSON_MAX) && within(&credit.job, ROLE_MAX))
}

pub(super) fn made_by(crew: &mut Vec<CrewMember>, written: &[CrewCredit]) {
    let made: Vec<CrewMember> = written
        .iter()
        .map(|credit| member(crew, &credit.name, &credit.job))
        .collect();
    crew.retain(directs);
    crew.extend(made);
}

pub(super) fn directed_by(crew: &mut Vec<CrewMember>, names: &[String]) {
    let (directing, rest): (Vec<CrewMember>, Vec<CrewMember>) =
        std::mem::take(crew).into_iter().partition(directs);
    let written = names
        .iter()
        .map(|name| known(&directing, name).unwrap_or_else(|| new(name, DIRECTING[0])));
    *crew = written.chain(rest).collect();
}

fn directs(member: &CrewMember) -> bool {
    DIRECTING.contains(&member.job.as_str())
}

fn known(crew: &[CrewMember], name: &str) -> Option<CrewMember> {
    crew.iter()
        .find(|member| member.name.eq_ignore_ascii_case(name))
        .cloned()
}

fn member(crew: &[CrewMember], name: &str, job: &str) -> CrewMember {
    let known = known(crew, name).unwrap_or_else(|| new(name, job));
    CrewMember {
        job: job.to_string(),
        ..known
    }
}

fn new(name: &str, job: &str) -> CrewMember {
    CrewMember {
        name: name.to_string(),
        tmdb_id: None,
        job: job.to_string(),
        profile_url: None,
    }
}

#[cfg(test)]
mod tests;
