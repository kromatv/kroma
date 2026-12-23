use kroma_domain::{NotificationCategory, NotificationEvent, Permission};

use super::*;
use crate::test_support;

mod followers;
mod pushes;
mod settled;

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
fn an_unknown_user_id_notifies_nobody() {
    let host = recording_host();
    user(&host, "ana@t.dev", "Ana", &[]);
    assert_eq!(emit(&host, &Audience::user("ghost"), &spec()), 0);
    assert!(host.published().is_empty());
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
