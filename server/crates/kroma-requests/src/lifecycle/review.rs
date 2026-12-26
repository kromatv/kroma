use anyhow::{bail, Result};

use kroma_module_host::HostStorage;
use kroma_primitives::now_ms;

use crate::db;
use crate::held;
use crate::model::{MediaRequest, RequestStatus};

use super::availability::match_one;
use super::notify::{notify_requester, publish, settle_review};
use super::wanted::materialize_wanted;

#[cfg(test)]
mod tests;

pub fn approve_request<S: HostStorage>(
    state: &S,
    id: &str,
    reviewer: Option<&str>,
) -> Result<MediaRequest> {
    if held::request(state, id)?.status == RequestStatus::Denied {
        bail!("request was denied; delete it and ask again");
    }
    materialize_wanted(state, id)?;
    let approved = RequestStatus::Approved;
    db::set_request_status(state.db(), id, approved, reviewer, None, now_ms())?;
    let status = match_one(state, id)?.unwrap_or(approved);
    settle_review(state, id, reviewer);
    // A no-op until the downloads milestone registers this job key.
    state.trigger_job("acquisition.search", "request-approved");
    announce(state, id, status)
}

pub fn deny_request<S: HostStorage>(
    state: &S,
    id: &str,
    reviewer: &str,
    note: Option<&str>,
) -> Result<MediaRequest> {
    let denied = RequestStatus::Denied;
    if !db::set_request_status(state.db(), id, denied, Some(reviewer), note, now_ms())? {
        bail!("request not found");
    }
    settle_review(state, id, Some(reviewer));
    announce(state, id, denied)
}

fn announce<S: HostStorage>(state: &S, id: &str, status: RequestStatus) -> Result<MediaRequest> {
    publish(state, id, status);
    let req = held::request(state, id)?;
    notify_requester(state, &req, status);
    Ok(req)
}
