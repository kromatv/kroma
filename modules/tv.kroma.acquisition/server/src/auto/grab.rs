use anyhow::Result;
use kroma::host::HostStorage;
use kroma::primitives::{now_ms, short_hash};

use super::title_kind;
use crate::rules::blocklist::{self, Blocked};
use crate::search::{grab_link, grab_spec_from_release, queue, CachedRelease};
use crate::wire::Kind;

/// Who a grab answers to.
pub(crate) struct Grab {
    pub(crate) title: Option<(String, Option<u32>)>,
    pub(crate) request_id: Option<String>,
    pub(crate) rows: Vec<String>,
}

pub(crate) fn grab_candidate<S: HostStorage>(
    state: &S,
    candidate: &CachedRelease,
    grab: &Grab,
) -> Result<()> {
    let (title, year) = grab.title.clone().unzip();
    let link = resolved_link(state, candidate)?;
    let spec = grab_spec_from_release(
        &candidate.view,
        &link,
        candidate.tmdb_id,
        title,
        year.flatten(),
        grab.request_id.clone(),
        grab.rows.clone(),
        candidate.view.upgrade,
    );
    let row = queue(state, &spec, candidate.view.verdict)?;
    crate::peers::downloads::activate(state, &row.id);
    Ok(())
}

fn resolved_link<S: HostStorage>(state: &S, candidate: &CachedRelease) -> Result<String> {
    let unresolved = match grab_link(state, &candidate.view, &candidate.magnet_or_url) {
        Ok(link) => return Ok(link),
        Err(e) => e,
    };
    let reason = format!("download link not resolved: {unresolved:#}");
    blocklist::add(state.store(), &unresolved_entry(candidate, reason))?;
    Err(unresolved.context("the release is blocklisted, its download link was not resolved"))
}

fn unresolved_entry(candidate: &CachedRelease, reason: String) -> Blocked {
    let kind = title_kind(&candidate.view.target);
    Blocked {
        id: short_hash(&format!(
            "unresolved|{}|{}|{}",
            kind.as_str(),
            candidate.tmdb_id,
            candidate.view.title
        )),
        kind: Kind(kind),
        tmdb_id: candidate.tmdb_id,
        release_title: candidate.view.title.clone(),
        info_hash: candidate.info_hash.clone(),
        indexer_id: Some(candidate.view.indexer_id.clone()),
        reason,
        added_at: now_ms(),
    }
}
