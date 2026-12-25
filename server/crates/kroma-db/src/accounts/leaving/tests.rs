use kroma_domain::{Permission, PlayRecord};

use super::*;
use crate::accounts::test_support::{mk_user, pool};
use crate::{create_user, plays_count, record_play, user_by_id, PlayFilter};

const RUNS_THE_SERVER: [Permission; 2] = [Permission::UsersManage, Permission::SettingsManage];

fn holding(pool: &Pool, name: &str, permissions: &[Permission]) -> String {
    let email = format!("{name}@test.dev");
    create_user(pool, &email, name, "hash", permissions)
        .unwrap()
        .id
}

fn watched_by(pool: &Pool, user_id: &str) {
    let play = PlayRecord {
        user_id: Some(user_id.into()),
        username: Some("ana".into()),
        kind: "movie".into(),
        title: "Metropolis".into(),
        ended_at: 100,
        ..PlayRecord::default()
    };
    record_play(pool, &play).unwrap();
}

fn plays_of(pool: &Pool, user_id: &str) -> i64 {
    let filter = PlayFilter {
        user: Some(user_id.into()),
        ..PlayFilter::default()
    };
    plays_count(pool, &filter).unwrap()
}

#[test]
fn a_member_who_leaves_takes_their_plays_and_nobody_elses() {
    let p = pool();
    let ana = mk_user(&p, "ana@test.dev", "ana").id;
    let bob = mk_user(&p, "bob@test.dev", "bob").id;
    watched_by(&p, &ana);
    watched_by(&p, &bob);

    let gone = delete_own_account(&p, &ana).unwrap();

    assert!(gone);
    assert!(user_by_id(&p, &ana).unwrap().is_none());
    assert!(user_by_id(&p, &bob).unwrap().is_some());
    assert_eq!((plays_of(&p, &ana), plays_of(&p, &bob)), (0, 1));
}

#[test]
fn the_only_admin_stays_and_keeps_their_plays() {
    let p = pool();
    let owner = holding(&p, "owner", &Permission::all());
    holding(&p, "users-only", &[Permission::UsersManage]);
    holding(&p, "settings-only", &[Permission::SettingsManage]);
    watched_by(&p, &owner);

    let gone = delete_own_account(&p, &owner).unwrap();

    assert!(!gone);
    assert!(leaving(&p, &owner).unwrap().unwrap().only_admin);
    assert!(user_by_id(&p, &owner).unwrap().is_some());
    assert_eq!(plays_of(&p, &owner), 1);
}

#[test]
fn an_admin_leaves_once_another_can_run_the_server() {
    let p = pool();
    let owner = holding(&p, "owner", &Permission::all());
    let next = holding(&p, "next", &RUNS_THE_SERVER);

    let first = delete_own_account(&p, &owner).unwrap();
    let second = delete_own_account(&p, &next).unwrap();

    assert_eq!((first, second), (true, false));
}

#[test]
fn an_admin_who_has_not_joined_yet_does_not_count() {
    let p = pool();
    let owner = holding(&p, "owner", &Permission::all());
    let invited = holding(&p, "invited", &RUNS_THE_SERVER);
    p.execute("UPDATE users SET waiting = 1 WHERE id = ?1", [&invited])
        .unwrap();

    let found = leaving(&p, &owner).unwrap();

    assert!(found.unwrap().only_admin);
}

#[test]
fn an_account_is_known_by_whether_it_has_a_password() {
    let p = pool();
    let ana = mk_user(&p, "ana@test.dev", "ana").id;
    let member = |password| {
        Some(Leaving {
            password,
            only_admin: false,
        })
    };

    let with = leaving(&p, &ana).unwrap();
    crate::set_user_password(&p, &ana, "").unwrap();
    let without = leaving(&p, &ana).unwrap();

    assert_eq!((with, without), (member(true), member(false)));
    assert_eq!(leaving(&p, "nobody").unwrap(), None);
}
