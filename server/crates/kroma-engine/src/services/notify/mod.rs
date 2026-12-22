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
pub mod digest;
pub mod preferences;
pub mod push;
pub mod record;
pub mod render;
pub mod subject;
pub mod types;

use kroma_db::notifications::StoredNotification;
use kroma_module_host::{Event, HostStorage};
use serde_json::json;

use kroma_domain::{Audience, DeliveryStatus, NotificationSettle, NotificationSpec, User};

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
    let mut pushes = Vec::new();
    let mut sent = 0;
    for user in recipients {
        match deliver(state, user, &spec, &mut pushes, &types) {
            Ok(true) => sent += 1,
            Ok(false) => {}
            Err(e) => {
                tracing::warn!(
                    error = %e, user = %user.id, event = spec.event.as_str(),
                    "notify: delivery failed"
                );
            }
        }
    }
    push::send_behind(state, pushes);
    sent
}

// `Ok(false)` means they have this category or type muted, or were told this
// already.
fn deliver<S: HostStorage>(
    state: &S,
    user: &User,
    spec: &NotificationSpec,
    pushes: &mut Vec<push::Push>,
    types: &types::NotificationTypes,
) -> anyhow::Result<bool> {
    let category = spec.category();
    // One connection for the whole DB half of the delivery: the checks and the
    // insert run on it instead of taking two from the pool.
    let conn = state.db().get()?;
    let (in_app, push_allowed) =
        db::notifications::allows(&conn, &user.id, category, types.kind_of(spec))?;
    if !in_app {
        return Ok(false);
    }
    if let Some(key) = spec.dedupe_key.as_deref() {
        if db::notifications::holds_dedupe_key(&conn, &user.id, key)? {
            return Ok(false);
        }
    }

    let now = now_ms();
    let id = crate::services::scan::short_hash(&format!(
        "notification|{}|{}|{}",
        user.id,
        spec.event.as_str(),
        crate::services::auth::random_token()
    ));
    // The row we are about to write, kept in hand: rendering the push below needs
    // exactly this, and re-SELECTing it would be a query plus two JSON parses for
    // data already sitting here.
    let mut stored = StoredNotification::from_spec(id, spec, now);
    let written = db::notifications::insert_notification(&conn, user.id.as_str(), &stored)?;
    stored.id = written.id.clone();
    stored.count = written.count;

    // Wake this user's open clients. Addressed, so the bell on someone else's
    // browser does not tick for a notification that isn't theirs.
    state.publish_to(
        &user.id,
        Event::new(
            "notification.created",
            json!({ "id": stored.id, "unread": written.unread, "unseen": written.unseen }),
        ),
    );

    // Then the device, best-effort: the row is already written, so a push
    // service being down costs a push, not the notification.
    if !push_allowed {
        drop(conn);
        record::withheld(state, &user.id, &stored.id, DeliveryStatus::SkippedMuted);
    } else if db::notifications::claim_push(&conn, &stored.id, now)? {
        // Sized on the way out: the device fetches this URL itself, over its own
        // network, and a lock-screen thumbnail has no use for the master (see
        // `art`).
        let subjects = subject::Subjects::from(
            db::notifications::subject_facts(&conn, std::slice::from_ref(&stored))
                .unwrap_or_default(),
        );
        let rendered = art::sized_for_push(
            render::render(&stored, render::locale_of(user), &subjects, types),
            &state.setting_str(crate::services::media_ticket::SIGNING_KEY_SETTING, ""),
        );
        pushes.push((user.id.clone(), rendered));
    } else {
        drop(conn);
        record::withheld(state, &user.id, &stored.id, DeliveryStatus::Throttled);
    }
    Ok(true)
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
mod tests {
    use std::time::{Duration, Instant};

    use kroma_domain::{NotificationCategory, NotificationDelivery, NotificationEvent, Permission};

    use super::*;
    use crate::test_support;

    // A real app host with its bus tapped: the shared decorator forwards every
    // method to the app state and captures what was published.
    type RecordingHost = kroma_module_host::testing::Recording<crate::state::SharedState>;

    fn recording_host() -> RecordingHost {
        RecordingHost::new(test_support::test_state())
    }

    fn spec() -> NotificationSpec {
        NotificationSpec::new(
            NotificationEvent::RequestApproved,
            "notifications.request.approved.title",
            "notifications.request.approved.body",
        )
        .param("title", "Dune")
    }

    fn user(host: &RecordingHost, email: &str, name: &str, perms: &[Permission]) -> String {
        kroma_db::create_user(host.db(), email, name, "h", perms)
            .unwrap()
            .id
    }

    #[test]
    fn emit_to_one_user_writes_a_row_and_wakes_only_them() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[]);
        let bo = user(&host, "bo@t.dev", "Bo", &[]);

        assert_eq!(emit(&host, &Audience::user(ana.clone()), &spec()), 1);

        let conn = host.db().get().unwrap();
        assert_eq!(db::notifications::unread_count(&conn, &ana).unwrap(), 1);
        assert_eq!(db::notifications::unread_count(&conn, &bo).unwrap(), 0);
        // And the bus event was addressed, not broadcast.
        assert_eq!(
            host.published(),
            vec![(Some(ana), "notification.created".to_string())]
        );
    }

    #[test]
    fn an_audience_that_cannot_be_resolved_notifies_nobody_rather_than_failing() {
        let host = recording_host();
        user(&host, "ana@t.dev", "Ana", &[]);
        host.db()
            .get()
            .unwrap()
            .execute("DROP TABLE users", [])
            .unwrap();

        assert_eq!(emit(&host, &Audience::Everyone, &spec()), 0);
        assert!(host.published().is_empty());
    }

    #[test]
    fn a_recipient_whose_row_cannot_be_written_does_not_cost_the_others_theirs() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[]);
        let bo = user(&host, "bo@t.dev", "Bo", &[]);
        let conn = host.db().get().unwrap();
        let recipients = db::notifications::recipients(&conn).unwrap();
        drop(conn);
        assert_eq!(recipients.len(), 2);
        host.db()
            .get()
            .unwrap()
            .execute("DROP TABLE notifications", [])
            .unwrap();

        assert_eq!(emit_to(&host, &recipients, &spec()), 0);
        assert!(
            host.published().is_empty(),
            "{ana} and {bo} were never told"
        );
    }

    #[test]
    fn permission_audience_reaches_only_capability_holders() {
        let host = recording_host();
        let mod_ = user(&host, "mod@t.dev", "Mod", &[Permission::RequestsManage]);
        let plain = user(&host, "plain@t.dev", "Plain", &[Permission::Playback]);

        let sent = emit(
            &host,
            &Audience::permission(Permission::RequestsManage),
            &spec(),
        );
        assert_eq!(sent, 1);

        let conn = host.db().get().unwrap();
        assert_eq!(db::notifications::unread_count(&conn, &mod_).unwrap(), 1);
        assert_eq!(db::notifications::unread_count(&conn, &plain).unwrap(), 0);
    }

    #[test]
    fn everyone_audience_reaches_every_account() {
        let host = recording_host();
        let a = user(&host, "a@t.dev", "A", &[]);
        let b = user(&host, "b@t.dev", "B", &[]);
        assert_eq!(emit(&host, &Audience::Everyone, &spec()), 2);
        let conn = host.db().get().unwrap();
        assert_eq!(db::notifications::unread_count(&conn, &a).unwrap(), 1);
        assert_eq!(db::notifications::unread_count(&conn, &b).unwrap(), 1);
    }

    #[test]
    fn a_muted_category_is_skipped_without_a_row_or_an_event() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[]);
        db::notifications::set_prefs(
            host.db(),
            &ana,
            &[kroma_domain::CategoryPref {
                category: NotificationCategory::Requests,
                in_app: false,
                push: false,
            }],
            &[],
        )
        .unwrap();

        assert_eq!(emit(&host, &Audience::user(ana.clone()), &spec()), 0);
        let conn = host.db().get().unwrap();
        assert_eq!(db::notifications::unread_count(&conn, &ana).unwrap(), 0);
        assert!(
            host.published().is_empty(),
            "muted user should not be woken"
        );
    }

    #[test]
    fn muting_one_category_leaves_the_others_alone() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[]);
        db::notifications::set_prefs(
            host.db(),
            &ana,
            &[kroma_domain::CategoryPref {
                category: NotificationCategory::Media,
                in_app: false,
                push: false,
            }],
            &[],
        )
        .unwrap();
        // The spec is a `requests` event, which is untouched by the media mute.
        assert_eq!(emit(&host, &Audience::user(ana), &spec()), 1);
    }

    #[test]
    fn a_push_a_reader_muted_is_written_down_against_the_device_it_would_have_woken() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[]);
        register_device(&host, &ana);
        db::notifications::set_prefs(
            host.db(),
            &ana,
            &[kroma_domain::CategoryPref {
                category: NotificationCategory::Requests,
                in_app: true,
                push: false,
            }],
            &[],
        )
        .unwrap();

        assert_eq!(emit(&host, &Audience::user(ana.clone()), &spec()), 1);

        let conn = host.db().get().unwrap();
        let written = db::notification_deliveries::deliveries_for_user(&conn, &ana, 10).unwrap();
        assert_eq!(written.len(), 1);
        assert_eq!(written[0].status, DeliveryStatus::SkippedMuted);
        assert_eq!(written[0].device.as_deref(), Some("iPhone"));
    }

    #[test]
    fn a_reader_with_no_device_registered_leaves_no_record_of_a_push_that_was_never_due() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[]);
        db::notifications::set_prefs(
            host.db(),
            &ana,
            &[kroma_domain::CategoryPref {
                category: NotificationCategory::Requests,
                in_app: true,
                push: false,
            }],
            &[],
        )
        .unwrap();

        assert_eq!(emit(&host, &Audience::user(ana.clone()), &spec()), 1);

        let conn = host.db().get().unwrap();
        assert!(db::notification_deliveries::deliveries_for_user(&conn, &ana, 10)
            .unwrap()
            .is_empty());
    }

    #[test]
    fn an_unknown_user_id_notifies_nobody() {
        let host = recording_host();
        user(&host, "ana@t.dev", "Ana", &[]);
        assert_eq!(emit(&host, &Audience::user("ghost"), &spec()), 0);
        assert!(host.published().is_empty());
    }

    fn register_device(host: &RecordingHost, user_id: &str) {
        db::push_subs::upsert_subscription(
            host.db(),
            &kroma_db::push_subs::NewSubscription {
                id: "sub-1".into(),
                user_id: user_id.to_string(),
                transport: kroma_domain::PushTransport::WebPush,
                endpoint: "https://push.example/1".into(),
                p256dh: None,
                auth: None,
                device: Some("iPhone".into()),
                seal_key: None,
            },
            1,
        )
        .unwrap();
    }

    fn failing_job() -> NotificationSpec {
        NotificationSpec::new(
            NotificationEvent::SystemJobFailed,
            "notifications.system.job.failed.title",
            "notifications.system.job.failed.body",
        )
        .param_key("job", "jobs.library.scan.name")
        .subject(kroma_domain::NotificationSubject::job("library.scan"))
    }

    fn rows(host: &RecordingHost, user: &str) -> Vec<kroma_db::notifications::StoredNotification> {
        let conn = host.db().get().unwrap();
        db::notifications::list_notifications(&conn, user, 50, false).unwrap()
    }

    #[test]
    fn the_same_failure_twice_is_one_row_that_counts_them() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[]);

        emit(&host, &Audience::user(ana.clone()), &failing_job());
        emit(&host, &Audience::user(ana.clone()), &failing_job());

        let inbox = rows(&host, &ana);
        assert_eq!(inbox.len(), 1);
        assert_eq!(inbox[0].count, 2);
    }

    #[test]
    fn two_different_jobs_failing_are_two_rows() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[]);
        let other = failing_job()
            .param_key("job", "jobs.library.rescan.name")
            .subject(kroma_domain::NotificationSubject::job("library.rescan"));

        emit(&host, &Audience::user(ana.clone()), &failing_job());
        emit(&host, &Audience::user(ana.clone()), &other);

        assert_eq!(rows(&host, &ana).len(), 2);
    }

    #[test]
    fn a_folded_row_raises_one_banner_rather_than_one_per_repeat() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[]);

        emit(&host, &Audience::user(ana.clone()), &failing_job());
        emit(&host, &Audience::user(ana.clone()), &failing_job());

        let conn = host.db().get().unwrap();
        let pushed: Option<i64> = conn
            .query_row(
                "SELECT pushed_at FROM notifications WHERE user_id = ?1",
                [&ana],
                |r| r.get(0),
            )
            .unwrap();
        assert!(pushed.is_some());
        assert!(!db::notifications::claim_push(&conn, &rows(&host, &ana)[0].id, 0).unwrap());
    }

    #[test]
    fn a_repeat_the_throttle_held_back_is_recorded_as_throttled_against_the_row_it_folded_into() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[]);
        register_device(&host, &ana);

        emit(&host, &Audience::user(ana.clone()), &failing_job());
        emit(&host, &Audience::user(ana.clone()), &failing_job());

        let row = rows(&host, &ana)[0].id.clone();
        let conn = host.db().get().unwrap();
        let written = db::notification_deliveries::deliveries_for_user(&conn, &ana, 10).unwrap();
        let throttled: Vec<_> = written
            .iter()
            .filter(|d| d.status == DeliveryStatus::Throttled)
            .collect();
        assert_eq!(throttled.len(), 1);
        assert_eq!(throttled[0].notification_id.as_deref(), Some(row.as_str()));
        assert!(!written
            .iter()
            .any(|d| d.status == DeliveryStatus::SkippedMuted));
    }

    fn attempts_once_written(host: &RecordingHost, user: &str) -> Vec<NotificationDelivery> {
        let deadline = Instant::now() + Duration::from_secs(10);
        loop {
            let conn = host.db().get().unwrap();
            let written =
                db::notification_deliveries::deliveries_for_user(&conn, user, 10).unwrap();
            if !written.is_empty() || Instant::now() >= deadline {
                return written;
            }
            drop(conn);
            std::thread::sleep(Duration::from_millis(10));
        }
    }

    #[test]
    fn the_push_for_a_row_leaves_after_it_and_is_written_down_against_it() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[]);
        register_device(&host, &ana);

        emit(&host, &Audience::user(ana.clone()), &failing_job());

        let attempts = attempts_once_written(&host, &ana);
        let row = rows(&host, &ana)[0].id.clone();
        assert_eq!(attempts.len(), 1);
        assert_eq!(attempts[0].status, DeliveryStatus::Failed);
        assert_eq!(attempts[0].notification_id.as_deref(), Some(row.as_str()));
    }

    #[test]
    fn a_muted_repeat_is_recorded_against_the_row_it_folded_into() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[]);
        register_device(&host, &ana);
        db::notifications::set_prefs(
            host.db(),
            &ana,
            &[kroma_domain::CategoryPref {
                category: failing_job().category(),
                in_app: true,
                push: false,
            }],
            &[],
        )
        .unwrap();

        emit(&host, &Audience::user(ana.clone()), &failing_job());
        emit(&host, &Audience::user(ana.clone()), &failing_job());

        let row = rows(&host, &ana)[0].id.clone();
        let conn = host.db().get().unwrap();
        let written = db::notification_deliveries::deliveries_for_user(&conn, &ana, 10).unwrap();
        assert_eq!(written.len(), 2);
        assert!(written.iter().all(|d| {
            d.status == DeliveryStatus::SkippedMuted
                && d.notification_id.as_deref() == Some(row.as_str())
        }));
    }

    #[test]
    fn an_event_that_names_no_subject_never_folds() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[]);

        emit(&host, &Audience::user(ana.clone()), &spec());
        emit(&host, &Audience::user(ana.clone()), &spec());

        assert_eq!(rows(&host, &ana).len(), 2);
    }

    fn asked_to_decide(request_id: &str) -> NotificationSpec {
        NotificationSpec::new(
            NotificationEvent::RequestSubmitted,
            "notifications.request.submitted.title",
            "notifications.request.submitted.body",
        )
        .param("title", "Dune")
        .param("user", "Ana")
        .subject(kroma_domain::NotificationSubject::request(request_id))
        .action(kroma_domain::ActionSpec {
            id: "approve".into(),
            label_key: "notifications.action.approve".into(),
            kind: kroma_domain::ActionKind::Api,
            href: format!("/api/requests/{request_id}/approve"),
            method: Some("POST".into()),
            style: kroma_domain::ActionStyle::Primary,
            verb: None,
        })
    }

    #[test]
    fn a_settled_row_stops_asking_every_admin_that_holds_it() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[Permission::RequestsManage]);
        let bo = user(&host, "bo@t.dev", "Bo", &[Permission::RequestsManage]);
        emit(
            &host,
            &Audience::permission(Permission::RequestsManage),
            &asked_to_decide("req-7"),
        );

        resolve(
            &host,
            &kroma_domain::NotificationSubject::request("req-7"),
            NotificationEvent::RequestSubmitted,
            Some(&ana),
        );

        let conn = host.db().get().unwrap();
        for who in [&ana, &bo] {
            let row = &db::notifications::list_notifications(&conn, who, 10, false).unwrap()[0];
            let rendered = render::render(
                row,
                "en",
                &subject::Subjects::default(),
                &types::NotificationTypes::default(),
            );
            assert!(rendered.resolved);
            assert!(rendered.actions.is_empty());
        }
    }

    #[test]
    fn a_subject_that_cannot_be_settled_settles_nothing_rather_than_failing() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[Permission::RequestsManage]);
        emit(
            &host,
            &Audience::permission(Permission::RequestsManage),
            &asked_to_decide("req-7"),
        );
        host.db()
            .get()
            .unwrap()
            .execute("DROP TABLE notifications", [])
            .unwrap();

        let settled = resolve(
            &host,
            &kroma_domain::NotificationSubject::request("req-7"),
            NotificationEvent::RequestSubmitted,
            Some(&ana),
        );

        assert_eq!(settled, 0);
    }

    #[test]
    fn the_host_callback_settles_through_the_same_path_a_producer_uses() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[Permission::RequestsManage]);
        emit(
            &host,
            &Audience::permission(Permission::RequestsManage),
            &asked_to_decide("req-7"),
        );

        let settled = kroma_module_host::HostCtx::resolve_notifications(
            host.inner(),
            &kroma_domain::NotificationSubject::request("req-7"),
            NotificationEvent::RequestSubmitted,
            Some(&ana),
        );

        assert_eq!(settled, 1);
    }

    #[test]
    fn a_row_nobody_settled_keeps_its_buttons() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[Permission::RequestsManage]);
        emit(
            &host,
            &Audience::permission(Permission::RequestsManage),
            &asked_to_decide("req-7"),
        );

        let conn = host.db().get().unwrap();
        let row = &db::notifications::list_notifications(&conn, &ana, 10, false).unwrap()[0];
        let rendered = render::render(
            row,
            "en",
            &subject::Subjects::default(),
            &types::NotificationTypes::default(),
        );

        assert!(!rendered.resolved);
        assert_eq!(rendered.actions.len(), 1);
    }

    #[test]
    fn a_settled_row_names_the_account_that_settled_it() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[Permission::RequestsManage]);
        emit(
            &host,
            &Audience::permission(Permission::RequestsManage),
            &asked_to_decide("req-7"),
        );
        resolve(
            &host,
            &kroma_domain::NotificationSubject::request("req-7"),
            NotificationEvent::RequestSubmitted,
            Some(&ana),
        );

        let conn = host.db().get().unwrap();
        let rows = db::notifications::list_notifications(&conn, &ana, 10, false).unwrap();
        let facts = db::notifications::subject_facts(&conn, &rows).unwrap();
        let rendered = render::render(
            &rows[0],
            "en",
            &subject::Subjects::from(facts),
            &types::NotificationTypes::default(),
        );

        assert_eq!(rendered.resolved_by.map(|a| a.name), Some("Ana".to_string()));
    }

    #[test]
    fn each_emission_mints_a_distinct_id() {
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[]);
        emit(&host, &Audience::user(ana.clone()), &spec());
        emit(&host, &Audience::user(ana.clone()), &spec());
        let conn = host.db().get().unwrap();
        // Two rows, not one clobbered by a colliding primary key.
        assert_eq!(db::notifications::unread_count(&conn, &ana).unwrap(), 2);
    }
    // A show plus one episode, and the three independent ways an account can
    // come to follow it.
    fn seed_show(host: &RecordingHost) {
        let conn = host.db().get().unwrap();
        conn.execute("INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','shows','/x','now')", []).unwrap();
        conn.execute(
            "INSERT INTO shows (id,library,title,added_at) VALUES ('shw','lib','Show','now')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO items (id,kind,title,container,library,show_id,season,episode,added_at) \
             VALUES ('ep1','episode','E','mkv','lib','shw',1,1,'now')",
            [],
        )
        .unwrap();
    }

    #[test]
    fn a_follower_is_anyone_who_listed_watched_or_started_the_show() {
        // Three separate signals, deliberately unioned: someone who added the
        // show to their list has never played it, and someone mid-season may
        // never have used the list. Missing any of them means a new episode is
        // announced to the wrong people.
        let host = recording_host();
        seed_show(&host);
        let lister = user(&host, "l@t.dev", "Lister", &[]);
        let watcher = user(&host, "w@t.dev", "Watcher", &[]);
        let viewer = user(&host, "v@t.dev", "Viewer", &[]);
        let stranger = user(&host, "s@t.dev", "Stranger", &[]);

        let conn = host.db().get().unwrap();
        conn.execute(
            "INSERT INTO my_list (user_id,item_id,added_at) VALUES (?1,'shw',0)",
            [&lister],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO watched (user_id,item_id,watched_at) VALUES (?1,'shw',0)",
            [&watcher],
        )
        .unwrap();
        // Progress is recorded against the EPISODE, and has to resolve up to the
        // show it belongs to.
        conn.execute(
            "INSERT INTO progress (user_id,item_id,position_ms,duration_ms,updated_at) VALUES (?1,'ep1',60000,600000,0)",
            [&viewer],
        )
        .unwrap();
        drop(conn);

        assert_eq!(emit(&host, &Audience::followers("shw"), &spec()), 3);
        let conn = host.db().get().unwrap();
        for follower in [&lister, &watcher, &viewer] {
            assert_eq!(
                db::notifications::unread_count(&conn, follower).unwrap(),
                1,
                "follower {follower} was missed"
            );
        }
        assert_eq!(
            db::notifications::unread_count(&conn, &stranger).unwrap(),
            0
        );
    }

    #[test]
    fn following_a_show_twice_still_only_notifies_once() {
        // The three signals are a UNION, not a sum: someone who listed a show AND
        // is watching it must not get the same episode announced twice.
        let host = recording_host();
        seed_show(&host);
        let keen = user(&host, "k@t.dev", "Keen", &[]);
        let conn = host.db().get().unwrap();
        conn.execute(
            "INSERT INTO my_list (user_id,item_id,added_at) VALUES (?1,'shw',0)",
            [&keen],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO watched (user_id,item_id,watched_at) VALUES (?1,'shw',0)",
            [&keen],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO progress (user_id,item_id,position_ms,duration_ms,updated_at) VALUES (?1,'ep1',1,2,0)",
            [&keen],
        )
        .unwrap();
        drop(conn);

        assert_eq!(emit(&host, &Audience::followers("shw"), &spec()), 1);
        let conn = host.db().get().unwrap();
        assert_eq!(db::notifications::unread_count(&conn, &keen).unwrap(), 1);
    }

    #[test]
    fn a_show_nobody_follows_notifies_nobody() {
        let host = recording_host();
        seed_show(&host);
        user(&host, "a@t.dev", "A", &[]);
        assert_eq!(emit(&host, &Audience::followers("shw"), &spec()), 0);
        assert_eq!(
            emit(&host, &Audience::followers("no-such-show"), &spec()),
            0
        );
        assert!(host.published().is_empty());
    }

    #[test]
    fn the_row_the_push_renders_from_is_the_one_just_written() {
        // `deliver` re-reads the just-inserted row via `ORDER BY created_at DESC
        // LIMIT 1`; same-millisecond rows tie on that column, so this pins that the
        // freshly-written one is still findable - a silent push drop otherwise.
        let host = recording_host();
        let ana = user(&host, "ana@t.dev", "Ana", &[]);
        emit(&host, &Audience::user(ana.clone()), &spec());
        emit(&host, &Audience::user(ana.clone()), &spec());

        let conn = host.db().get().unwrap();
        let rows = db::notifications::list_notifications(&conn, &ana, 10, false).unwrap();
        assert_eq!(rows.len(), 2);
        // Distinct ids, and the newest-first window of size 1 finds one of them
        // rather than nothing.
        assert_ne!(rows[0].id, rows[1].id);
        let newest = db::notifications::list_notifications(&conn, &ana, 1, false).unwrap();
        assert_eq!(newest.len(), 1);
        assert!(rows.iter().any(|r| r.id == newest[0].id));
    }
}
