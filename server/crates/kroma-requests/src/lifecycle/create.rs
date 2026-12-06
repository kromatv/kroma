use anyhow::{anyhow, Result};

use kroma_module_host::HostStorage;
use kroma_primitives::now_ms;

use crate::db;
use crate::tmdb::discover::{self, DiscoverRawDetail};
use crate::model::{
    CreateRequestBody, EpisodeRef, MediaRequest, Permission, RequestKind, RequestStatus, User,
};

use super::availability::match_one;
use super::notify::{notify_moderators, publish};
use super::review::approve_request;
use super::wanted::{materialize_wanted, merge_target, normalize_episodes};
use super::{language, tmdb_key};

#[cfg(test)]
mod tests;

/// Create (or duplicate-merge) a request. Auto-approves when the requester
/// holds `requests.auto`. A request already reviewed is widened only by an
/// account that could have approved the addition itself.
pub fn create_request<S: HostStorage>(
    state: &S,
    user: &User,
    body: &CreateRequestBody,
) -> Result<MediaRequest> {
    let key = tmdb_key(state)?;
    let lang = language(state);
    let detail = discover::detail(&key, &lang, body.kind, body.tmdb_id)
        .map_err(|()| anyhow!("TMDB lookup failed"))?
        .ok_or_else(|| anyhow!("title not found on TMDB"))?;
    let ask = Ask::of(user, body);
    let conn = state.db().get()?;
    let open = db::find_open_request(&conn, body.kind, body.tmdb_id)?;
    drop(conn);
    if let Some(existing) = open {
        return join_open(state, ask, &existing);
    }
    let new = new_request(body, &detail, ask);
    db::insert_request(state.db(), &new, now_ms())?;
    publish(state, &new.id, RequestStatus::Pending);
    review_new(state, user, &new.id)?;
    let conn = state.db().get()?;
    db::get_request(&conn, &new.id)?.ok_or_else(|| anyhow!("request vanished after insert"))
}

struct Ask<'a> {
    user: &'a User,
    seasons: Option<Vec<u32>>,
    episodes: Option<Vec<EpisodeRef>>,
}

impl<'a> Ask<'a> {
    fn of(user: &'a User, body: &CreateRequestBody) -> Self {
        let (seasons, episodes) = match body.kind {
            RequestKind::Movie => (None, None),
            RequestKind::Show => (
                sorted_seasons(body.seasons.clone()),
                normalize_episodes(body.episodes.clone()),
            ),
        };
        Self {
            user,
            seasons,
            episodes,
        }
    }
}

fn sorted_seasons(seasons: Option<Vec<u32>>) -> Option<Vec<u32>> {
    seasons.filter(|s| !s.is_empty()).map(|mut s| {
        s.sort_unstable();
        s.dedup();
        s
    })
}

fn join_open<S: HostStorage>(
    state: &S,
    ask: Ask<'_>,
    existing: &MediaRequest,
) -> Result<MediaRequest> {
    let user = ask.user;
    if existing.kind == RequestKind::Show && may_widen(user, existing) {
        merge_show_request(state, existing, ask.seasons, ask.episodes)?;
    }
    if existing.status == RequestStatus::Pending && user.can(Permission::RequestsAuto) {
        approve_request(state, &existing.id, Some(&user.id))?;
    }
    let conn = state.db().get()?;
    db::get_request(&conn, &existing.id)?.ok_or_else(|| anyhow!("request vanished during merge"))
}

fn new_request(
    body: &CreateRequestBody,
    detail: &DiscoverRawDetail,
    ask: Ask<'_>,
) -> db::NewRequest {
    let id = kroma_primitives::short_hash(&format!(
        "request|{}|{}|{}",
        body.kind.as_str(),
        body.tmdb_id,
        kroma_primitives::random_token()
    ));
    db::NewRequest {
        id,
        kind: body.kind,
        tmdb_id: body.tmdb_id,
        title: detail.title.clone(),
        year: detail.year,
        poster_url: detail.poster_url.clone(),
        seasons: ask.seasons,
        episodes: ask.episodes,
        status: RequestStatus::Pending,
        requested_by: Some(ask.user.id.clone()),
    }
}

fn review_new<S: HostStorage>(state: &S, user: &User, id: &str) -> Result<()> {
    if user.can(Permission::RequestsAuto) {
        approve_request(state, id, Some(&user.id))?;
        return Ok(());
    }
    let matched = match_one(state, id)?;
    if matched.is_some_and(|status| status != RequestStatus::Pending) {
        return Ok(());
    }
    let conn = state.db().get()?;
    let pending = db::get_request(&conn, id)?;
    drop(conn);
    if let Some(pending) = pending {
        notify_moderators(state, &pending, user);
    }
    Ok(())
}

fn may_widen(user: &User, existing: &MediaRequest) -> bool {
    existing.status == RequestStatus::Pending
        || user.can(Permission::RequestsAuto)
        || user.can(Permission::RequestsManage)
}

fn merge_show_request<S: HostStorage>(
    state: &S,
    existing: &MediaRequest,
    asked_seasons: Option<Vec<u32>>,
    asked_episodes: Option<Vec<EpisodeRef>>,
) -> Result<()> {
    let (merged_seasons, merged_episodes) = merge_target(
        existing.seasons.clone(),
        existing.episodes.clone(),
        asked_seasons,
        asked_episodes,
    );
    let seasons_changed = merged_seasons != existing.seasons;
    let episodes_changed = merged_episodes != existing.episodes;
    if seasons_changed {
        db::set_request_seasons(
            state.db(),
            &existing.id,
            merged_seasons.as_deref(),
            now_ms(),
        )?;
    }
    if episodes_changed {
        db::set_request_episodes(
            state.db(),
            &existing.id,
            merged_episodes.as_deref(),
            now_ms(),
        )?;
    }
    if seasons_changed || episodes_changed {
        if matches!(
            existing.status,
            RequestStatus::Approved | RequestStatus::PartiallyAvailable
        ) {
            materialize_wanted(state, &existing.id)?;
        }
        publish(state, &existing.id, existing.status);
    }
    Ok(())
}
