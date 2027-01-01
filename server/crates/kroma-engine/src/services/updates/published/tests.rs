use serde_json::json;

use super::*;
use crate::test_support::{serve_json, test_state_with_releases};

const SHA256: &str = "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824";

fn at(url: &str) -> Published {
    Published {
        url: url.to_owned(),
        sha256: SHA256.to_owned(),
    }
}

fn released() -> SharedState {
    let (feed, _) = serve_json(|path| match path {
        "/tags/soundtracks" => (
            200,
            json!({
                "tag_name": "soundtracks",
                "html_url": "",
                "assets": [{
                    "name": "soundtracks.db",
                    "browser_download_url": "https://x/soundtracks.db",
                    "digest": format!("sha256:{SHA256}"),
                }],
            }),
        ),
        _ => (404, json!({})),
    });
    test_state_with_releases(&feed)
}

#[test]
fn a_file_of_a_release_is_found_by_its_name_with_its_hash() {
    let state = released();

    let found = Published::find(&state, "soundtracks", "soundtracks.db").unwrap();

    assert_eq!(found, Some(at("https://x/soundtracks.db")));
}

#[test]
fn a_release_or_a_file_that_is_missing_is_no_error() {
    let state = released();

    let no_release = Published::find(&state, "nothing", "soundtracks.db").unwrap();
    let no_file = Published::find(&state, "soundtracks", "other.db").unwrap();

    assert_eq!((no_release, no_file), (None, None));
}

#[test]
fn a_file_is_checked_against_its_published_hash() {
    let dir = kroma_testing::temp_dir("published");
    let (good, bad) = (dir.path().join("good"), dir.path().join("bad"));
    std::fs::write(&good, b"hello").unwrap();
    std::fs::write(&bad, b"hallo").unwrap();

    let file = at("https://x/hello");

    assert!(file.verify(&good).is_ok());
    assert!(file.verify(&bad).unwrap_err().to_string().contains("checksum"));
}

#[test]
fn only_the_official_releases_host_a_file_of_the_official_feed() {
    let elsewhere = at("https://example.com/kroma.spk").official(None);
    let released = at(&format!("{OFFICIAL_DOWNLOADS}v0.1.39/kroma.spk")).official(None);
    let own_feed = at("http://127.0.0.1:9/kroma.spk").official(Some("http://127.0.0.1:9"));

    assert!(elsewhere.unwrap_err().to_string().contains("official"));
    assert!(released.is_ok());
    assert!(own_feed.is_ok());
}
