use axum::http::StatusCode;

use crate::api::test_support::{TestApp, seed_playable_item, test_app};
use crate::model::flags::{Audience, Flag};
use crate::services::flags;

fn clip() -> Vec<u8> {
    let dir = kroma_testing::temp_dir("it-kv1-clip");
    std::fs::read(kroma_testing::clip(dir.path())).expect("read the fixture clip")
}

async fn is_played_by_kv1(t: &TestApp, title: &str) -> bool {
    let id = seed_playable_item(&t.state, title, &clip());
    let uri = format!("/api/items/{id}/hls/copy/0/0/index.m3u8");
    let (status, headers, _) = t.owner().get_with(&uri, &[]).await;
    assert_eq!(status, StatusCode::OK);
    headers.contains_key("x-hls-whole")
}

fn only(account: &str) -> Audience {
    Audience::Accounts {
        accounts: [account.to_string()].into(),
    }
}

#[tokio::test]
async fn nobody_is_played_a_film_by_kv1_until_the_owner_says_so() {
    let t = test_app();

    let before = is_played_by_kv1(&t, "Before").await;
    flags::choose(&t.state, Flag::Kv1, &Audience::Everyone);
    let after = is_played_by_kv1(&t, "After").await;

    assert!(!before);
    assert!(after);
}

#[tokio::test]
async fn kv1_plays_the_films_of_the_accounts_it_is_given_to_and_no_other() {
    let t = test_app();
    flags::choose(&t.state, Flag::Kv1, &only("somebody-else"));
    let theirs = is_played_by_kv1(&t, "Theirs").await;
    flags::choose(&t.state, Flag::Kv1, &only(&t.user_id));

    let ours = is_played_by_kv1(&t, "Ours").await;

    assert!(!theirs);
    assert!(ours);
}
