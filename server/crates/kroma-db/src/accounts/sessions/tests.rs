use super::*;
use crate::accounts::test_support::*;
use crate::accounts::{access_token_user, create_access_token, list_access_tokens};
use crate::admin_users;

#[test]
fn sessions_resolve_and_expire() {
    let p = pool();
    let u = mk_user(&p, "a@b.c", "alice");
    create_session(&p, "sess-tok", &u.id, FUTURE, Some("acc-tok")).unwrap();
    assert_eq!(session_user(&p, "sess-tok").unwrap().unwrap().id, u.id);
    assert_eq!(
        session_device_id(&p, "sess-tok").unwrap(),
        Some(kroma_primitives::short_hash("acc-tok"))
    );

    create_session(&p, "old-sess", &u.id, 1, None).unwrap();
    assert!(session_user(&p, "old-sess").unwrap().is_none());
    assert!(session_device_id(&p, "old-sess").unwrap().is_none());

    delete_session(&p, "sess-tok").unwrap();
    assert!(session_user(&p, "sess-tok").unwrap().is_none());
}

#[test]
fn a_new_session_takes_the_users_expired_ones_with_it() {
    let p = pool();
    let user = mk_user(&p, "a@b.c", "alice");
    let other = mk_user(&p, "d@e.f", "dave");
    create_session(&p, "expired", &user.id, 1, Some("dev")).unwrap();
    create_session(&p, "live", &user.id, FUTURE, Some("dev")).unwrap();
    create_session(&p, "theirs", &other.id, 1, None).unwrap();

    create_session(&p, "renewed", &user.id, FUTURE, Some("dev")).unwrap();

    let tokens: Vec<String> = p
        .get()
        .unwrap()
        .prepare("SELECT token FROM sessions ORDER BY token")
        .unwrap()
        .query_map([], |r| r.get(0))
        .unwrap()
        .collect::<rusqlite::Result<_>>()
        .unwrap();
    let mut kept: Vec<String> = ["live", "renewed", "theirs"].map(stored).to_vec();
    kept.sort();
    assert_eq!(tokens, kept);
}

#[test]
fn renewing_stamps_the_account_and_relabels_the_device_beside_the_new_session() {
    let p = pool();
    let user = mk_user(&p, "a@b.c", "alice");
    create_access_token(&p, "dev", &user.id, FUTURE, true, &ua("Firefox")).unwrap();
    create_session(&p, "expired", &user.id, 1, Some("dev")).unwrap();

    renew_session(
        &p,
        "renewed",
        &user.id,
        FUTURE,
        "dev",
        &ua("Kroma/1.0 (iPhone 17 Pro; iOS 26.0)"),
    )
    .unwrap();

    assert_eq!(session_user(&p, "renewed").unwrap().unwrap().id, user.id);
    assert_eq!(
        session_device_id(&p, "renewed").unwrap(),
        Some(kroma_primitives::short_hash("dev"))
    );
    let device = &list_access_tokens(&p, &user.id).unwrap()[0];
    assert_eq!(
        device.user_agent.as_deref(),
        Some("Kroma/1.0 (iPhone 17 Pro; iOS 26.0)")
    );
    assert!(device.last_seen.is_some());
    let account = admin_users(&p)
        .unwrap()
        .into_iter()
        .find(|u| u.id == user.id)
        .unwrap();
    assert!(account.last_seen.is_some());
    let left: i64 = p
        .get()
        .unwrap()
        .query_row(
            "SELECT COUNT(*) FROM sessions WHERE token = 'expired'",
            [],
            |r| r.get(0),
        )
        .unwrap();
    assert_eq!(left, 0);
}

#[test]
fn revoking_other_sessions_keeps_the_caller_and_the_device_it_came_from() {
    let p = pool();
    let user = mk_user(&p, "a@b.c", "alice");

    create_access_token(&p, "dev-phone", &user.id, FUTURE, true, &ua("iPhone")).unwrap();
    create_access_token(&p, "dev-laptop", &user.id, FUTURE, true, &ua("Mac")).unwrap();
    create_session(&p, "sess-phone", &user.id, FUTURE, Some("dev-phone")).unwrap();
    create_session(&p, "sess-laptop", &user.id, FUTURE, Some("dev-laptop")).unwrap();

    revoke_other_sessions(&p, &user.id, "sess-phone").unwrap();

    assert!(session_user(&p, "sess-phone").unwrap().is_some());
    assert!(session_user(&p, "sess-laptop").unwrap().is_none());
    assert!(access_token_user(&p, "dev-phone").unwrap().is_some());
    assert!(access_token_user(&p, "dev-laptop").unwrap().is_none());
}

#[test]
fn an_unknown_keep_token_revokes_every_device_credential() {
    let p = pool();
    let user = mk_user(&p, "a@b.c", "alice");
    create_access_token(&p, "dev-phone", &user.id, FUTURE, true, &ua("iPhone")).unwrap();
    create_session(&p, "sess-phone", &user.id, FUTURE, Some("dev-phone")).unwrap();

    revoke_other_sessions(&p, &user.id, "sess-gone").unwrap();

    assert!(session_user(&p, "sess-phone").unwrap().is_none());
    assert!(access_token_user(&p, "dev-phone").unwrap().is_none());
    assert!(list_access_tokens(&p, &user.id).unwrap().is_empty());
}

#[test]
fn revoke_all_sessions_evicts_everything() {
    let p = pool();
    let user = mk_user(&p, "a@b.c", "alice");
    create_access_token(&p, "dev-phone", &user.id, FUTURE, true, &ua("iPhone")).unwrap();
    create_access_token(&p, "dev-laptop", &user.id, FUTURE, true, &ua("Mac")).unwrap();
    create_session(&p, "sess-phone", &user.id, FUTURE, Some("dev-phone")).unwrap();
    create_session(&p, "sess-laptop", &user.id, FUTURE, Some("dev-laptop")).unwrap();

    revoke_all_sessions(&p, &user.id).unwrap();

    assert!(session_user(&p, "sess-phone").unwrap().is_none());
    assert!(session_user(&p, "sess-laptop").unwrap().is_none());
    assert!(access_token_user(&p, "dev-phone").unwrap().is_none());
    assert!(access_token_user(&p, "dev-laptop").unwrap().is_none());
}
