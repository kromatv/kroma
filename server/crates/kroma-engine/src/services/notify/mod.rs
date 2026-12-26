//! Notification delivery: who gets told, and how they hear about it.
//!
//! One entry point, [`emit`]: producers describe WHAT happened (a
//! [`NotificationSpec`]) and WHO should hear it (an [`Audience`]); everything
//! else — resolving recipients, honouring preferences, persisting a row, waking
//! open clients — happens here.
//!
//! Emission is synchronous and does DB work: call it from a blocking context,
//! never inline in an async handler.

pub mod art;
pub mod confine;
mod deliver;
pub mod digest;
pub mod preferences;
pub mod push;
pub mod record;
pub mod render;
pub mod subject;
pub mod suggest;
pub mod types;

use kroma_module_host::{Event, HostStorage};
use serde_json::json;

use kroma_domain::{Audience, NotificationSettle, NotificationSpec, User};

use self::deliver::Delivery;
use crate::db;
use crate::services::jobs::now_ms;

// Returns full `User`s: the caller needs `language` to render for each
// recipient, so re-fetching per id would be a query per notification.
fn recipients_of<S: HostStorage>(audience: &Audience, state: &S) -> anyhow::Result<Vec<User>> {
    // The single-recipient case is by far the most common (a request approved,
    // a report triaged) and has an indexed lookup; only the set-valued audiences
    // need the whole account list.
    if let Audience::User { id } = audience {
        return Ok(db::user_by_id(state.db(), id)?.into_iter().collect());
    }
    let conn = state.db().get()?;
    let all = db::notifications::recipients(&conn)?;
    Ok(match audience {
        Audience::User { .. } => unreachable!("handled above"),
        Audience::Permission { permission } => {
            all.into_iter().filter(|u| u.can(*permission)).collect()
        }
        Audience::Everyone => all,
        Audience::Followers { show_id } => {
            let ids: std::collections::HashSet<String> =
                db::notifications::followers_of_show(&conn, show_id)?
                    .into_iter()
                    .collect();
            all.into_iter().filter(|u| ids.contains(&u.id)).collect()
        }
    })
}

/// Tell an audience that something happened.
///
/// Per recipient: skip if they muted the category, persist a row rendered in
/// their language on read, then wake their open clients with an addressed bus
/// event. Their devices are pushed to after, on a thread of their own, so the
/// caller never waits on a push service. Returns how many were actually
/// notified, none for a spec that has already expired.
///
/// Failures are contained per recipient a notification is never the point of
/// the operation that triggered it, so one bad row must not fail an approval.
pub fn emit<S: HostStorage>(state: &S, audience: &Audience, spec: &NotificationSpec) -> usize {
    if spec.expires_at.is_some_and(|at| at <= now_ms()) {
        return 0;
    }
    let recipients = match recipients_of(audience, state) {
        Ok(r) => r,
        Err(e) => {
            tracing::warn!(error = %e, event = spec.event.as_str(), "notify: cannot resolve audience");
            return 0;
        }
    };
    emit_to(state, &recipients, spec)
}

/// [`emit`] with the audience already resolved.
///
/// The digest announces many shows in one run; going through `emit` each time
/// would re-read the whole user table per show, so it resolves once and calls
/// this. The VAPID key and push subject are resolved here too, for the same
/// reason: they are per-server, not per-recipient.
pub fn emit_to<S: HostStorage>(state: &S, recipients: &[User], spec: &NotificationSpec) -> usize {
    if recipients.is_empty() {
        return 0;
    }
    let types = types::types_of(state);
    let Some(spec) = types.complete(spec) else {
        tracing::warn!(
            r#type = spec.module_type.as_deref().unwrap_or_default(),
            "notify: no installed module declares this type"
        );
        return 0;
    };
    let delivery = Delivery {
        state,
        spec: &spec,
        types: &types,
    };
    let delivered = delivery.to_all(recipients);
    push::send_behind(state, delivered.pushes);
    delivered.sent
}

/// Say that a subject no longer needs anyone: every row about it raised by
/// `event` keeps its place and its words, loses its actions, and names who
/// settled it. One write for every recipient, so the admin who did not act
/// sees it too.
///
/// Returns how many rows moved. A failure is contained: settling is never the
/// point of the operation that triggered it.
pub fn resolve<S: HostStorage>(
    state: &S,
    subject: &kroma_domain::NotificationSubject,
    event: kroma_domain::NotificationEvent,
    by: Option<&str>,
) -> usize {
    settle(state, &NotificationSettle::every(subject.clone(), event, by))
}

/// [`resolve`] for every holder, or only for the reader `settle.user` names,
/// as when they answered on another device. Each holder's open screens hear
/// which of their rows moved.
pub fn settle<S: HostStorage>(state: &S, settle: &NotificationSettle) -> usize {
    let about = db::notifications::AboutSubject {
        subject: &settle.subject,
        event: settle.event,
        holder: settle.user.as_deref(),
    };
    let settling = db::notifications::Settling {
        by: settle.by.as_deref(),
        at: now_ms(),
    };
    let moved = state.db().get().and_then(|conn| {
        db::notifications::settle_subject(&conn, about, settling).map_err(Into::into)
    });
    match moved {
        Ok(rows) => {
            rows.iter().for_each(|row| publish_updated(state, row));
            rows.len()
        }
        Err(e) => {
            tracing::warn!(error = %e, kind = %settle.subject.kind, "notify: cannot settle a subject");
            0
        }
    }
}

/// Tell a reader's open screens that one of their rows changed in place: it
/// was settled, so its buttons are gone.
pub fn publish_updated<S: HostStorage>(state: &S, row: &db::notifications::HeldRow) {
    state.publish_to(
        &row.user_id,
        Event::new("notification.updated", json!({ "id": row.id })),
    );
}

/// Tell a user's clients that their counts moved (they read, saw, archived or
/// deleted something), so every open device's badge agrees.
pub fn publish_counts<S: HostStorage>(state: &S, user_id: &str, unread: u32, unseen: u32) {
    state.publish_to(
        user_id,
        Event::new(
            "notification.read",
            json!({ "unread": unread, "unseen": unseen }),
        ),
    );
}

#[cfg(test)]
mod request_news;

#[cfg(test)]
mod tests;
