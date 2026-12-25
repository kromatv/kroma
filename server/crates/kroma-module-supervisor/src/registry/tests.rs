use std::sync::Mutex;
use std::sync::atomic::{AtomicUsize, Ordering};

use axum::Router;
use axum::body::{Body, Bytes};
use axum::response::Redirect;
use axum::routing::get;

use super::*;
use crate::test_support::supervisor;

async fn serve(app: Router) -> String {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
    tokio::spawn(async move { axum::serve(listener, app).await });
    format!("http://127.0.0.1:{port}")
}

fn in_pieces() -> Body {
    let pieces = ["ab", "cd"].map(|piece| Ok::<_, std::io::Error>(Bytes::from(piece)));
    Body::from_stream(futures_util::stream::iter(pieces))
}

async fn read(url: &str, max_bytes: u64, progress: FetchProgress<'_>) -> anyhow::Result<Vec<u8>> {
    let bounded = Bounded {
        client: &reqwest::Client::new(),
        url,
        max_bytes,
        on_progress: Some(progress),
    };
    bounded.read(&mut None).await
}

fn urls(texts: &[&str]) -> Vec<reqwest::Url> {
    texts.iter().map(|text| text.parse().unwrap()).collect()
}

#[test]
fn a_registry_root_resolves_to_the_descriptor_at_the_well_known_path() {
    for root in [
        "https://mods.example.com",
        "https://mods.example.com/",
        "  https://mods.example.com  ",
    ] {
        assert_eq!(
            registry_document_url(root),
            "https://mods.example.com/registry.json"
        );
    }
    assert_eq!(
        registry_document_url("https://example.com/kroma/"),
        "https://example.com/kroma/registry.json",
    );
}

#[test]
fn a_url_that_already_names_a_document_is_left_alone() {
    for doc in [
        "https://mods.example.com/registry.json",
        "https://mods.example.com/index.json",
        "https://mods.example.com/m/tv.kroma.torrents.json",
    ] {
        assert_eq!(registry_document_url(doc), doc);
    }
}

#[test]
fn only_a_step_from_https_down_to_http_is_a_downgrade() {
    let secure = urls(&["https://mods.example.com/"]);
    let plain = urls(&["http://mods.example.com/"]);

    assert!(downgraded(&secure, &plain[0]));
    assert!(downgraded(
        &[secure.clone(), plain.clone()].concat(),
        &plain[0]
    ));
    assert!(!downgraded(&secure, &secure[0]));
    assert!(!downgraded(&plain, &plain[0]));
}

#[tokio::test]
async fn a_body_is_read_up_to_its_ceiling_and_no_further() {
    let app = Router::new()
        .route("/whole", get(|| async { "abcd" }))
        .route("/pieces", get(|| async { in_pieces() }));
    let site = serve(app).await;
    let seen = Mutex::new(Vec::new());

    for (page, total) in [("whole", Some(4)), ("pieces", None)] {
        let url = format!("{site}/{page}");
        let fits = read(&url, 4, &|got, of| seen.lock().unwrap().push((got, of))).await;
        let too_long = read(&url, 3, &|_, _| {}).await;

        assert_eq!(fits.unwrap(), b"abcd");
        assert!(too_long.is_err());
        assert_eq!(seen.lock().unwrap().last(), Some(&(4, total)));
    }
}

#[tokio::test]
async fn a_catalog_asked_for_twice_is_fetched_once() {
    static ASKED: AtomicUsize = AtomicUsize::new(0);
    let app = Router::new().route(
        "/registry.json",
        get(|| async { format!("{}", ASKED.fetch_add(1, Ordering::SeqCst)) }),
    );
    let site = serve(app).await;
    let dir = kroma_testing::temp_dir("registry-twice");
    let supervisor = supervisor(dir.path());

    let first = supervisor.fetch_catalog(&site).await.unwrap();
    let second = supervisor.fetch_catalog(&site).await.unwrap();

    assert_eq!((first, second), (0.into(), 0.into()));
}

#[tokio::test]
async fn a_catalog_that_only_sends_elsewhere_is_given_up_on() {
    static ASKED: AtomicUsize = AtomicUsize::new(0);
    let app = Router::new().route(
        "/registry.json",
        get(|| async {
            ASKED.fetch_add(1, Ordering::SeqCst);
            Redirect::temporary("/registry.json")
        }),
    );
    let site = serve(app).await;
    let dir = kroma_testing::temp_dir("registry-loop");

    let refused = supervisor(dir.path())
        .fetch_catalog(&site)
        .await
        .unwrap_err();

    assert!(
        refused.to_string().contains("is not a registry document"),
        "{refused}"
    );
    assert_eq!(ASKED.load(Ordering::SeqCst), 1 + MAX_REDIRECTS);
}

#[tokio::test]
async fn a_bundle_is_only_downloaded_over_https() {
    let site = serve(Router::new().route("/m.kmod", get(|| async { "bundle" }))).await;
    let dir = kroma_testing::temp_dir("registry-plain");
    let supervisor = supervisor(dir.path());

    let refused = supervisor
        .download_artifact(&format!("{site}/m.kmod"), None, &|_, _| {})
        .await;

    assert!(refused.is_err());
}

#[test]
fn a_bundle_matches_its_checksum_in_either_case_or_is_refused() {
    let sum = crate::origin::sha256_hex(b"bundle");

    assert!(verify_sha256(b"bundle", &format!(" {} ", sum.to_uppercase())).is_ok());
    assert!(verify_sha256(b"bundles", &sum).is_err());
}
