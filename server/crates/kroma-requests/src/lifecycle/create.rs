use anyhow::Result;

use kroma_module_host::HostStorage;
use kroma_primitives::now_ms;

use crate::db;
use crate::held;
use crate::tmdb::discover::DiscoverRawDetail;
use crate::model::{
    CreateRequestBody, MediaRequest, Permission, RequestCoverage, RequestKind, RequestStatus, User,
};

use super::availability::match_one;
use super::notify::{notify_moderators, publish};
use super::review::approve_request;
use super::wanted::widen_wanted;
use crate::monitoring::fetch_detail;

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
    let detail = fetch_detail(state, body.kind, body.tmdb_id)?;
    let asked = asked_by(body);
    let conn = state.db().get()?;
    let open = db::find_open_request(&conn, body.kind, body.tmdb_id)?;
    drop(conn);
    if let Some(existing) = open {
        return join_open(state, user, (&existing, asked));
    }
    let new = new_request(user, &detail, asked);
    db::insert_request(state.db(), &new, now_ms())?;
    publish(state, &new.id, RequestStatus::Pending);
    review_new(state, user, &new.id)?;
    held::request(state, &new.id)
}

fn asked_by(body: &CreateRequestBody) -> RequestCoverage {
    let covers = RequestCoverage {
        seasons: body.seasons.clone(),
        episodes: body.episodes.clone(),
    };
    match body.kind {
        RequestKind::Movie => RequestCoverage::default(),
        RequestKind::Show => covers.sorted(),
    }
}

fn join_open<S: HostStorage>(
    state: &S,
    user: &User,
    (existing, asked): (&MediaRequest, RequestCoverage),
) -> Result<MediaRequest> {
    if existing.kind == RequestKind::Show && may_widen(user, existing) {
        widen(state, existing, asked)?;
    }
    if existing.status == RequestStatus::Pending && user.can(Permission::RequestsAuto) {
        approve_request(state, &existing.id, Some(&user.id))?;
    }
    held::request(state, &existing.id)
}

fn new_request(
    user: &User,
    detail: &DiscoverRawDetail,
    asked: RequestCoverage,
) -> db::NewRequest {
    let (kind, tmdb_id) = (detail.kind, detail.tmdb_id);
    let once = kroma_primitives::random_token();
    db::NewRequest {
        id: kroma_primitives::short_hash(&format!("request|{}|{tmdb_id}|{once}", kind.as_str())),
        kind,
        tmdb_id,
        title: detail.title.clone(),
        year: detail.year,
        poster_url: detail.poster_url.clone(),
        seasons: asked.seasons,
        episodes: asked.episodes,
        status: RequestStatus::Pending,
        requested_by: Some(user.id.clone()),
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
    notify_moderators(state, &held::request(state, id)?, user);
    Ok(())
}

fn may_widen(user: &User, existing: &MediaRequest) -> bool {
    existing.status == RequestStatus::Pending
        || user.can(Permission::RequestsAuto)
        || user.can(Permission::RequestsManage)
}

fn widen<S: HostStorage>(
    state: &S,
    existing: &MediaRequest,
    asked: RequestCoverage,
) -> Result<()> {
    let covered = RequestCoverage {
        seasons: existing.seasons.clone(),
        episodes: existing.episodes.clone(),
    };
    let joined = covered.clone().joined(asked.clone());
    if joined == covered {
        return Ok(());
    }
    db::set_request_coverage(state.db(), &existing.id, &joined)?;
    if matches!(
        existing.status,
        RequestStatus::Approved | RequestStatus::PartiallyAvailable
    ) {
        widen_wanted(state, &existing.id, asked)?;
    }
    publish(state, &existing.id, existing.status);
    Ok(())
}
