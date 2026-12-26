//! RSS sync: each indexer's latest releases, read without a query, matched to
//! monitored titles by name and year, and grabbed when they fill something
//! missing or upgrade something held. How a new episode lands within minutes
//! without asking every indexer for every episode.

use std::collections::{HashMap, HashSet};

use anyhow::Result;
use kroma::db::{self, WantedRow};
use kroma::domain::{MonitoredTitle, RequestKind};
use kroma::host::HostStorage;
use kroma::primitives::now_ms;
use kroma_module_sdk::requests::lifecycle::today_ymd;

mod offers;
mod picks;
mod targets;

use offers::Offer;
use picks::{grab_picks, keep_best, Pick, Picks};
use targets::target_for;

use crate::points::indexer::{IndexerRef, Query, Release};
use crate::rules::RuleBook;
use crate::search::same_title::clean_title;
use crate::search::standing::{monitored_titles, TitleKey};
use crate::search::whole_season::brings_only_monitored;

const LAST_RUN: &str = "rss_last_at";

#[derive(Debug, Default, PartialEq, Eq)]
pub struct RssSummary {
    pub releases: usize,
    pub matched: usize,
    pub grabbed: usize,
}

/// Reads every indexer's latest releases once `acqRssMinutes` has passed
/// since the last read.
pub fn rss_pass<S: HostStorage>(state: &S, log: &dyn Fn(String)) -> Result<RssSummary> {
    let now = now_ms();
    if !can_read(state, now)? {
        return Ok(RssSummary::default());
    }
    crate::rules::store::set_setting(state.store(), LAST_RUN, &now.to_string())?;
    let held = crate::peers::downloads::held_protocols(state);
    let indexers = crate::peers::indexers::enabled(state)?;
    let titles = monitored_titles(state)?;
    let feed = Feed {
        state,
        book: crate::rules::load(state)?,
        by_name: index_titles(&titles),
        held,
    };
    let (mut summary, picks) = feed.read_all(&indexers, log)?;
    summary.grabbed = grab_picks(state, picks, log);
    Ok(summary)
}

fn can_read<S: HostStorage>(state: &S, now: i64) -> Result<bool> {
    let minutes = state.setting_i64("acqRssMinutes", 15).max(0);
    Ok(minutes > 0
        && state.setting_bool("acqEnabled", false)
        && due(state, now, minutes)?
        && crate::peers::downloads::gate_open(state))
}

struct Feed<'a, S: HostStorage> {
    state: &'a S,
    book: RuleBook,
    by_name: HashMap<String, Vec<&'a MonitoredTitle>>,
    held: Vec<String>,
}

impl<'a, S: HostStorage> Feed<'a, S> {
    fn read_all(
        &self,
        indexers: &[IndexerRef],
        log: &dyn Fn(String),
    ) -> Result<(RssSummary, Picks<'a>)> {
        let mut summary = RssSummary::default();
        let mut picks = Picks::new();
        let latest = Query::Text {
            query: String::new(),
        };
        for indexer in indexers {
            match crate::search_indexer(self.state, indexer, &latest) {
                Ok(releases) => {
                    summary.releases += releases.len();
                    summary.matched += self.read(indexer, &releases, &mut picks)?;
                }
                Err(e) => log(format!("rss: {} did not answer: {e:#}", indexer.name)),
            }
        }
        Ok((summary, picks))
    }

    fn read(
        &self,
        indexer: &IndexerRef,
        releases: &[Release],
        picks: &mut Picks<'a>,
    ) -> Result<usize> {
        let mut matched = 0;
        for release in releases {
            let Some(title) = match_title(&self.by_name, &release.title) else {
                continue;
            };
            matched += 1;
            if let Some(pick) = self.pick(title, &Offer { release, indexer })? {
                keep_best(picks, title, pick);
            }
        }
        Ok(matched)
    }

    fn pick(&self, title: &MonitoredTitle, offer: &Offer) -> Result<Option<Pick>> {
        let key = (title.kind, title.tmdb_id);
        let rows = aired_rows(self.state, key)?;
        let parsed = kroma_scene::parse_release_name(&offer.release.title);
        let held = self.held.contains(&offer.release.protocol);
        let target = target_for(title, &parsed, &rows).filter(|_| !held);
        let Some((target, covered)) = target else {
            return Ok(None);
        };
        if offer.is_blocked(self.state, key)? {
            return Ok(None);
        }
        let standing = self.book.standing(self.state, key)?;
        if any_grabbed(&rows, &covered) {
            return Ok(None);
        }
        let Some(candidate) = offer.wanted_by(&standing, &target) else {
            return Ok(None);
        };
        let whole = brings_only_monitored(self.state, key, &target)?;
        Ok(whole.then_some(Pick {
            candidate,
            rows: covered,
        }))
    }
}

fn aired_rows<S: HostStorage>(state: &S, (kind, tmdb_id): TitleKey) -> Result<Vec<WantedRow>> {
    let conn = state.db().get()?;
    let today = today_ymd();
    Ok(db::wanted_for_title(&conn, kind, tmdb_id)?
        .into_iter()
        .filter(|w| w.air_date.as_deref().is_none_or(|d| d <= today.as_str()))
        .collect())
}

fn any_grabbed(rows: &[WantedRow], covered: &[String]) -> bool {
    rows.iter()
        .any(|w| w.status == "grabbed" && covered.contains(&w.id))
}

fn due<S: HostStorage>(state: &S, now: i64, minutes: i64) -> Result<bool> {
    let last: i64 = crate::rules::store::setting(state.store(), LAST_RUN)?
        .and_then(|v| v.parse().ok())
        .unwrap_or(0);
    Ok(now - last >= minutes * 60_000)
}

fn index_titles(titles: &[MonitoredTitle]) -> HashMap<String, Vec<&MonitoredTitle>> {
    let mut by_name: HashMap<String, Vec<&MonitoredTitle>> = HashMap::new();
    for title in titles {
        let names: HashSet<String> = std::iter::once(&title.title)
            .chain(title.aliases.iter())
            .map(|name| clean_title(name))
            .filter(|name| !name.is_empty())
            .collect();
        for name in names {
            by_name.entry(name).or_default().push(title);
        }
    }
    by_name
}

/// The monitored title a release is of: same cleaned name, the right kind,
/// and for a film a year within one of the title's.
pub(crate) fn match_title<'a>(
    by_name: &HashMap<String, Vec<&'a MonitoredTitle>>,
    release_name: &str,
) -> Option<&'a MonitoredTitle> {
    let parsed = kroma_scene::parse_release_name(release_name);
    let episodic = parsed.season.is_some() || parsed.full_season;
    by_name
        .get(&clean_title(&parsed.title))?
        .iter()
        .copied()
        .find(|title| match title.kind {
            RequestKind::Show => episodic,
            RequestKind::Movie => {
                !episodic
                    && match (title.year, parsed.year) {
                        (Some(want), Some(got)) => want.abs_diff(got) <= 1,
                        _ => true,
                    }
            }
        })
}

#[cfg(test)]
mod tests;
