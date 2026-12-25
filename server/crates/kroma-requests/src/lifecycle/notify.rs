use serde_json::json;

use kroma_module_host::{Event, HostStorage};

use crate::db;
use crate::model::{
    ActionSpec, ActionVerb, Audience, MediaRequest, NotificationEvent,
    NotificationSpec, NotificationSubject, Permission, PushCategory, RequestEventData,
    RequestKind, RequestStatus, User,
};

use super::availability::title_for_requester;

#[cfg(test)]
mod tests;

pub(super) fn publish<S: HostStorage>(state: &S, req_id: &str, status: RequestStatus) {
    // Clients depend on the wire shape `{ "type": "request.updated", id, status }`;
    // HostCtx::publish merges the topic under the `type` key.
    state.publish(Event::new(
        "request.updated",
        json!({ "id": req_id, "status": status.as_str() }),
    ));
}

// Only call on a real state change: [`publish`] fires on every touch, but a
// notification must mark a transition.
pub(crate) fn notify_requester<S: HostStorage>(
    state: &S,
    req: &MediaRequest,
    status: RequestStatus,
) {
    let (Some(user_id), Some(news)) = (req.requested_by.as_deref(), news_of(status)) else {
        return;
    };
    let link = request_link(state, req);
    let mut spec = about(req, status, news)
        .dedupe_key(transition_key(news.0, &req.id, status))
        .link(&link);
    if let Some(reviewer) = req.reviewed_by.as_deref() {
        spec = spec.actor(reviewer);
    }
    let denied = status == RequestStatus::Denied;
    if let Some(note) = req.note.as_deref().filter(|_| denied) {
        spec = spec.param("note", note);
    }
    if news.0 == NotificationEvent::RequestAvailable {
        spec = spec
            .push_category(PushCategory::MediaAvailable)
            .action(ActionSpec::says(ActionVerb::Watch, link));
    }
    state.notify(&Audience::user(user_id), &spec);
}

pub(super) fn notify_moderators<S: HostStorage>(state: &S, req: &MediaRequest, requester: &User) {
    let decided = |verb: ActionVerb, route: &str| {
        ActionSpec::says(verb, format!("/api/requests/{}/{route}", req.id))
    };
    let news = (NotificationEvent::RequestSubmitted, "submitted");
    let spec = about(req, req.status, news)
        .param("user", requester.username.clone())
        .actor(&requester.id)
        .link(format!("/admin/requests/{}", req.id))
        .push_category(PushCategory::RequestReview)
        .action(decided(ActionVerb::Approve, "approve"))
        .action(decided(ActionVerb::Deny, "deny"));
    state.notify(&Audience::permission(Permission::RequestsManage), &spec);
}

type News = (NotificationEvent, &'static str);

fn news_of(status: RequestStatus) -> Option<News> {
    match status {
        RequestStatus::Approved => Some((NotificationEvent::RequestApproved, "approved")),
        RequestStatus::Denied => Some((NotificationEvent::RequestDenied, "denied")),
        RequestStatus::Available | RequestStatus::PartiallyAvailable => {
            Some((NotificationEvent::RequestAvailable, "available"))
        }
        RequestStatus::Pending
        | RequestStatus::Searching
        | RequestStatus::Downloading
        | RequestStatus::Importing
        | RequestStatus::Failed => None,
    }
}

fn about(req: &MediaRequest, status: RequestStatus, (event, key): News) -> NotificationSpec {
    NotificationSpec::new(
        event,
        &format!("notifications.request.{key}.title"),
        &format!("notifications.request.{key}.body"),
    )
    .param("title", req.title.clone())
    .subject(NotificationSubject::request(&req.id))
    .data(&RequestEventData {
        request_id: req.id.clone(),
        kind: req.kind,
        tmdb_id: req.tmdb_id,
        status,
    })
    .image(req.poster_url.clone())
}

fn transition_key(event: NotificationEvent, req_id: &str, status: RequestStatus) -> String {
    format!("{}:{}:{}", event.as_str(), req_id, status.as_str())
}

pub(super) fn settle_review<S: HostStorage>(state: &S, req_id: &str, reviewer: Option<&str>) {
    state.resolve_notifications(
        &NotificationSubject::request(req_id),
        NotificationEvent::RequestSubmitted,
        reviewer,
    );
}

fn request_link<S: HostStorage>(state: &S, req: &MediaRequest) -> String {
    let local = title_for_requester(state, req).ok().flatten();
    match (req.kind, local) {
        (RequestKind::Movie, Some(id)) => format!("/movies/{id}"),
        (RequestKind::Show, Some(id)) => format!("/shows/{id}"),
        (_, None) => "/requests".to_string(),
    }
}

pub(super) fn notify_transition<S: HostStorage>(state: &S, id: &str, status: RequestStatus) {
    let Ok(conn) = state.db().get() else { return };
    let Ok(Some(req)) = db::get_request(&conn, id) else {
        return;
    };
    drop(conn);
    notify_requester(state, &req, status);
}
