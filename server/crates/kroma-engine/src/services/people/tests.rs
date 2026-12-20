use std::sync::Arc;

use anyhow::Result;
use tokio::sync::oneshot;

use super::*;
use crate::test_support::{seed_movie, test_state};

fn credited(state: &SharedState, name: &str) {
    let metadata = serde_json::json!({
        "tmdbId": 1,
        "tmdbUrl": "",
        "genres": [],
        "cast": [{"name": name, "tmdbId": 4242}],
    });
    state
        .db
        .get()
        .unwrap()
        .execute(
            "UPDATE items SET metadata = ?1 WHERE id = 'm0'",
            [metadata.to_string()],
        )
        .unwrap();
}

fn held(state: &SharedState) -> Result<Arc<db::Credits>> {
    state
        .people
        .get(&state.db, |_| anyhow::bail!("read by the caller"))
}

fn named(credits: &db::Credits) -> Option<String> {
    credits.resolve("4242").map(|person| person.name)
}

async fn read_ahead_seen(state: &SharedState) -> Arc<db::Credits> {
    for _ in 0..500 {
        if let Ok(credits) = held(state) {
            return credits;
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    panic!("the credits were not read again before the next ask");
}

#[tokio::test]
async fn a_start_reads_every_credit_once_what_came_before_is_done() {
    let state = test_state();
    seed_movie(&state, "m0");
    credited(&state, "Ada Lovelace");
    let (done, finished) = oneshot::channel::<()>();
    let before = tokio::spawn(async move {
        let _ = finished.await;
    });

    let warming = warm_credits_after(state.clone(), before);
    tokio::time::sleep(Duration::from_millis(20)).await;
    let early = held(&state).is_ok();
    done.send(()).unwrap();
    warming.await.unwrap();

    assert!(!early);
    assert_eq!(
        named(&held(&state).unwrap()).as_deref(),
        Some("Ada Lovelace")
    );
}

#[tokio::test]
async fn credits_read_once_are_read_again_once_their_tables_settle() {
    let state = test_state();
    seed_movie(&state, "m0");
    credited(&state, "Ada Lovelace");
    state.people.get(&state.db, db::Credits::read).unwrap();

    let follower = settle::after_settling(state.clone(), Duration::from_millis(10), FOLLOW);
    credited(&state, "Grace Hopper");
    let ahead = read_ahead_seen(&state).await;
    follower.abort();

    assert_eq!(named(&ahead).as_deref(), Some("Grace Hopper"));
}

#[test]
fn credits_that_cannot_be_read_at_a_start_are_left_to_the_first_visit() {
    let state = test_state();
    state
        .db
        .get()
        .unwrap()
        .execute("DROP TABLE people_found", [])
        .unwrap();

    warm(&state);

    assert!(held(&state).is_err());
}

#[tokio::test]
async fn credits_nobody_read_and_no_write_moved_are_not_read_ahead() {
    let state = test_state();
    seed_movie(&state, "m0");
    credited(&state, "Ada Lovelace");

    let follower = keep_credits_ahead(state.clone());
    tokio::time::sleep(Duration::from_millis(20)).await;
    follower.abort();

    assert!(held(&state).is_err());
}
