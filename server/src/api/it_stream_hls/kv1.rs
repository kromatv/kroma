use axum::http::StatusCode;

use super::{location, master};
use crate::api::test_support::{TestApp, demo_item_id, seed_playable_item, test_app};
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

#[tokio::test]
async fn a_tv_that_reads_dolby_is_sent_to_six_speakers_and_back_to_two_without_kv1() {
    const DOLBY: &str = "video=hevc,h264&copy=aac,ac3,eac3";
    let t = test_app();
    let id = demo_item_id("Blade Runner 2049");
    let asked = |mode| master(&id, mode, DOLBY);

    let (_, without) = location(&t, &asked("copy")).await;
    let (_, back) = location(&t, &asked("ac3-night")).await;
    flags::choose(&t.state, Flag::Kv1, &Audience::Everyone);
    let (_, with) = location(&t, &asked("copy")).await;
    let (_, levelled) = location(&t, &asked("aac-night")).await;
    let (_, stayed) = location(&t, &with).await;

    assert!(without.contains("/hls/aac/"), "{without}");
    assert!(back.contains("/hls/aac-night/"), "{back}");
    assert!(with.contains("/hls/ac3/"), "{with}");
    assert!(levelled.contains("/hls/ac3-night/"), "{levelled}");
    assert_eq!(stayed, "");
}

#[tokio::test]
async fn a_browser_on_six_speakers_is_sent_to_them_with_kv1_and_has_stereo_without() {
    let t = test_app();
    let id = demo_item_id("Blade Runner 2049");
    let asked = |mode| master(&id, mode, "video=hevc,h264&copy=aac6");

    let (_, without) = location(&t, &asked("aac")).await;
    flags::choose(&t.state, Flag::Kv1, &Audience::Everyone);
    let (_, with) = location(&t, &asked("aac")).await;
    let (_, stayed) = location(&t, &with).await;

    assert_eq!(without, "");
    assert!(with.contains("/hls/aac6/"), "{with}");
    assert_eq!(stayed, "");
}
