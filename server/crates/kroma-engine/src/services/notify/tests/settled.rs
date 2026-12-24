use super::*;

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

    assert_eq!(
        rendered.resolved_by.map(|a| a.name),
        Some("Ana".to_string())
    );
}
