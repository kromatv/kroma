use std::time::{Duration, Instant};

use kroma_domain::{DeliveryStatus, NotificationDelivery};

use super::*;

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
    assert!(
        db::notification_deliveries::deliveries_for_user(&conn, &ana, 10)
            .unwrap()
            .is_empty()
    );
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
        let written = db::notification_deliveries::deliveries_for_user(&conn, user, 10).unwrap();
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
