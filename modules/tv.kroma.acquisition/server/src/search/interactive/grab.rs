//! Grabbing one release out of the last interactive search: resolve its link,
//! approve the request the grab implies, and hand the queue a spec that says
//! whether it fills a hole, replaces a file, or sits beside it.

use anyhow::{anyhow, Result};
use kroma::db;
use kroma::domain::RequestStatus;
use kroma::host::HostStorage;
use kroma_scene::Verdict;

use super::interactive_search;
use crate::points::torrents::{DownloadRow, GrabSpec};
use crate::search::remembered::{recall, RememberedRelease};
use crate::search::subject::{resolve, Resolved, Subject};
use crate::search::targets::SearchScope;
use crate::search::{grab_link, grab_spec_from_release, queue, wanted_ids_for};

/// Grab one release from the last interactive search of this subject under the
/// same scope. Returns the queued download row; the caller kicks off the (slow)
/// engine add in the background via `DownloadManager::activate`.
pub fn grab_cached<S: HostStorage>(
    state: &S,
    subject: &Subject,
    scope: SearchScope,
    guid: &str,
    indexer_id: &str,
) -> Result<DownloadRow> {
    let choice = Choice {
        subject,
        scope,
        guid,
        indexer_id,
    };
    let release = choice.release(state)?;
    let link = grab_link(state, &release.view, &release.magnet_or_url)?;
    if link.is_empty() {
        return Err(anyhow!("release has no magnet or download link"));
    }
    approve_if_needed(state, subject)?;
    let spec = spec_of(&release, &link, resolve(state, subject, scope)?);
    queue(state, &spec, release.view.verdict)
}

fn spec_of(release: &RememberedRelease, link: &str, resolved: Resolved) -> GrabSpec {
    grab_spec_from_release(
        &release.view,
        link,
        release.tmdb_id,
        Some(resolved.title),
        resolved.year,
        resolved.request_id,
        wanted_ids_for(&resolved.ledger, &release.view),
        replaces(release.view.verdict),
    )
}

struct Choice<'a> {
    subject: &'a Subject,
    scope: SearchScope,
    guid: &'a str,
    indexer_id: &'a str,
}

impl Choice<'_> {
    // A direct grab with no prior search misses, so it searches and looks again.
    fn release<S: HostStorage>(&self, state: &S) -> Result<RememberedRelease> {
        if let Some(shown) = self.recalled(state)? {
            return Ok(shown);
        }
        interactive_search(state, self.subject, self.scope)?;
        self.recalled(state)?.ok_or_else(|| {
            anyhow!("release not found on the indexer anymore; run the search again")
        })
    }

    fn recalled<S: HostStorage>(&self, state: &S) -> Result<Option<RememberedRelease>> {
        let key = self.subject.cache_key(self.scope);
        recall(state.store(), &key, self.guid, self.indexer_id)
    }
}

/// Whether a grab with this verdict lands on media already on disk, so the
/// import places it against the file it meets instead of skipping. An admin
/// who grabs a release the rules called no better has overridden the verdict,
/// not asked for nothing to happen.
pub fn replaces(verdict: Option<Verdict>) -> bool {
    !matches!(verdict, None | Some(Verdict::Fill))
}

// Grabbing implies approval: a still-pending request has no wanted ledger, so
// it would stay stuck in "pending" with its download running.
fn approve_if_needed<S: HostStorage>(state: &S, subject: &Subject) -> Result<()> {
    let Subject::Request { request_id } = subject else {
        return Ok(());
    };
    let conn = state.db().get()?;
    let req = db::get_request(&conn, request_id)?.ok_or_else(|| anyhow!("request not found"))?;
    drop(conn);
    if matches!(req.status, RequestStatus::Pending | RequestStatus::Failed) {
        kroma_module_sdk::requests::lifecycle::approve_request(state, request_id, None)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests;
