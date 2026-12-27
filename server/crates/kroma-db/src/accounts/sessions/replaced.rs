use kroma_domain::User;

use super::{create_session, follow_replaced_account, session_user};
use crate::accounts::test_support::{mk_user, pool, ua, FUTURE};
use crate::accounts::{access_token_user, create_access_token};
use crate::Pool;

fn signed_in_on(pool: &Pool, user: &User, device: &str) {
    let credential = format!("{device} credential");
    create_access_token(pool, &credential, &user.id, FUTURE, true, &ua(device)).unwrap();
    create_session(pool, device, &user.id, FUTURE, Some(&credential)).unwrap();
}

fn comes_back_as(pool: &Pool, user: &User, id: &str) {
    let conn = pool.get().unwrap();
    conn.execute_batch("PRAGMA foreign_keys = OFF").unwrap();
    conn.execute("UPDATE users SET id = ?1 WHERE id = ?2", [id, &user.id])
        .unwrap();
    conn.execute_batch("PRAGMA foreign_keys = ON").unwrap();
}

#[test]
fn a_session_and_its_device_follow_the_account_that_came_back_under_another_id() {
    let pool = pool();
    let owner = mk_user(&pool, "Owner@b.c", "owner");
    signed_in_on(&pool, &owner, "laptop");
    signed_in_on(&pool, &owner, "phone");
    comes_back_as(&pool, &owner, "restored");

    follow_replaced_account(&pool, &owner, "laptop").unwrap();

    let session = session_user(&pool, "laptop").unwrap().unwrap();
    let (device, _) = access_token_user(&pool, "laptop credential")
        .unwrap()
        .unwrap();
    assert_eq!([session.id, device.id], ["restored", "restored"]);
    assert!(session_user(&pool, "phone").unwrap().is_none());
    assert!(access_token_user(&pool, "phone credential")
        .unwrap()
        .is_none());
}

#[test]
fn a_session_stays_with_an_account_that_is_still_there() {
    let pool = pool();
    let owner = mk_user(&pool, "owner@b.c", "owner");
    signed_in_on(&pool, &owner, "laptop");
    pool.write("UPDATE users SET email = 'new@b.c'", [])
        .unwrap();
    mk_user(&pool, "owner@b.c", "somebody");

    follow_replaced_account(&pool, &owner, "laptop").unwrap();

    let session = session_user(&pool, "laptop").unwrap().unwrap();
    assert_eq!(session.id, owner.id);
}

#[test]
fn a_session_of_an_account_nobody_took_the_place_of_stays_signed_out() {
    let pool = pool();
    let owner = mk_user(&pool, "owner@b.c", "owner");
    signed_in_on(&pool, &owner, "laptop");
    comes_back_as(&pool, &owner, "restored");
    pool.write("UPDATE users SET email = 'new@b.c'", [])
        .unwrap();

    follow_replaced_account(&pool, &owner, "laptop").unwrap();

    assert!(session_user(&pool, "laptop").unwrap().is_none());
}
