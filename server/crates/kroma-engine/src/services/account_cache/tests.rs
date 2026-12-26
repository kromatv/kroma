use super::*;
use crate::domain::Permission;
use kroma_db::testing::{TempPool, temp_pool};

const TOKEN: &str = "session-bearer";
const FUTURE: i64 = 4_102_444_800;

struct Signed {
    pool: TempPool,
    cache: AccountCache,
    user: User,
}

fn signed_in(tag: &str) -> Signed {
    let pool = temp_pool(tag);
    let user = db::create_user(&pool, "ana@t.dev", "ana", "hash", &[Permission::Playback]).unwrap();
    db::create_session(&pool, TOKEN, &user.id, FUTURE, None).unwrap();
    let cache = AccountCache::new(&pool);
    Signed { pool, cache, user }
}

fn rename_unseen(signed: &Signed, username: &str) {
    let elsewhere = db::open(signed.pool.path()).unwrap();
    db::set_user_username(&elsewhere, &signed.user.id, username).unwrap();
}

fn username(cache: &AccountCache) -> String {
    cache.session_user(TOKEN).unwrap().unwrap().username
}

#[test]
fn a_session_read_once_is_answered_from_memory() {
    let signed = signed_in("cache-hit");
    username(&signed.cache);
    rename_unseen(&signed, "ana-elsewhere");

    let remembered = signed.cache.remembered_user(TOKEN);

    assert_eq!(remembered.map(|u| u.username).as_deref(), Some("ana"));
}

#[test]
fn a_write_to_the_accounts_is_read_on_the_next_lookup() {
    let signed = signed_in("cache-written");
    username(&signed.cache);
    db::set_user_username(&signed.pool, &signed.user.id, "ana-renamed").unwrap();

    let remembered = signed.cache.remembered_user(TOKEN);
    let read = username(&signed.cache);

    assert!(remembered.is_none());
    assert_eq!(read, "ana-renamed");
}

#[test]
fn a_signed_out_session_resolves_to_nobody_on_the_next_lookup() {
    let signed = signed_in("cache-signed-out");
    username(&signed.cache);
    db::delete_session(&signed.pool, TOKEN).unwrap();

    let user = signed.cache.session_user(TOKEN).unwrap();

    assert!(user.is_none());
}

#[test]
fn a_write_to_another_table_keeps_the_session_in_memory() {
    let signed = signed_in("cache-unrelated");
    username(&signed.cache);
    signed
        .pool
        .execute(
            "INSERT INTO settings (key, value, updated_at) VALUES ('k', 'v', 't')",
            [],
        )
        .unwrap();

    let remembered = signed.cache.remembered_user(TOKEN);

    assert!(remembered.is_some());
}

#[test]
fn an_entry_read_before_a_concurrent_write_is_not_answered_after_it() {
    let signed = signed_in("cache-race");

    signed
        .cache
        .through(&signed.cache.sessions, sha(TOKEN), |pool| {
            let stale = db::live_session(pool, TOKEN)?.unwrap();
            db::set_user_username(pool, &signed.user.id, "ana-raced")?;
            Ok(Some((stale.user, stale.expires_at)))
        })
        .unwrap();

    assert!(signed.cache.remembered_user(TOKEN).is_none());
    assert_eq!(username(&signed.cache), "ana-raced");
}

#[test]
fn a_remembered_session_is_forgotten_once_it_expires() {
    let memo = Memo::default();
    let entry = |value| Entry { value, until: 100 };
    memo.keep(1, "tok".into(), entry("ana"));
    memo.keep(0, "tok".into(), entry("ana before a change"));

    let before = memo.recall("tok", 1, 99);
    let at_expiry = memo.recall("tok", 1, 100);

    assert_eq!(before, Some("ana"));
    assert_eq!(at_expiry, None);
}

#[test]
fn a_changed_title_rule_reaches_the_profile_on_the_next_lookup() {
    let signed = signed_in("cache-rules");
    signed.cache.profile(&signed.user.id).unwrap();
    db::set_title_rule(
        &signed.pool,
        (&signed.user.id, "m1"),
        Some(TitleRule::Block),
    )
    .unwrap();

    let profile = signed.cache.profile(&signed.user.id).unwrap();

    assert_eq!(profile.rules.get("m1"), Some(&TitleRule::Block));
}

fn sha(token: &str) -> String {
    kroma_primitives::sha256_hex(token)
}
