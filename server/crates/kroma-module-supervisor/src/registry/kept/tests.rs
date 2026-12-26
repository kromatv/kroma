use std::sync::Arc;
use std::sync::atomic::{AtomicU16, AtomicUsize, Ordering};
use std::time::{Duration, Instant};

use axum::Router;
use axum::http::StatusCode;
use axum::routing::get;
use kroma_testing::TempDir;
use serde_json::Value;

use super::{Age, KEPT_FOR};
use crate::Supervisor;
use crate::test_support::supervisor;

struct Registry {
    url: String,
    asked: Arc<AtomicUsize>,
    status: Arc<AtomicU16>,
    supervisor: Arc<Supervisor>,
    _dir: TempDir,
}

impl Registry {
    /// One that says `says(n)` the nth time it is asked.
    async fn saying(says: fn(usize) -> usize) -> Self {
        let asked = Arc::new(AtomicUsize::new(0));
        let status = Arc::new(AtomicU16::new(200));
        let (count, answers) = (asked.clone(), status.clone());
        let document = get(move || {
            let nth = count.fetch_add(1, Ordering::SeqCst);
            let status = StatusCode::from_u16(answers.load(Ordering::SeqCst)).unwrap();
            async move { (status, says(nth).to_string()) }
        });
        let app = Router::new().route("/registry.json", document);
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        tokio::spawn(async move { axum::serve(listener, app).await });
        let dir = kroma_testing::temp_dir("registry-kept");
        Self {
            url,
            asked,
            status,
            supervisor: supervisor(dir.path()),
            _dir: dir,
        }
    }

    async fn read(&self, age: Age) -> Result<Value, String> {
        let read = self.supervisor.catalog_document(&self.url, age).await;
        read.map(|document| (*document).clone())
            .map_err(|error| format!("{error:#}"))
    }

    fn was_read_and_asked_for(&self, read: Duration, asked: Duration) {
        let mut kept = self.supervisor.documents.kept();
        let document = kept.get_mut(&self.url).unwrap();
        document.read_at = Instant::now().checked_sub(read).unwrap();
        document.asked_at = Instant::now().checked_sub(asked).unwrap();
    }

    fn grows_old(&self) {
        self.supervisor.documents.grow_old();
    }

    fn asked(&self) -> usize {
        self.asked.load(Ordering::SeqCst)
    }
}

#[tokio::test]
async fn a_document_read_a_moment_ago_is_not_fetched_again() {
    let registry = Registry::saying(|nth| nth).await;

    let first = registry.read(Age::Fresh).await;
    let second = registry.read(Age::Fresh).await;

    assert_eq!((first, second), (Ok(0.into()), Ok(0.into())));
}

#[tokio::test]
async fn an_old_document_is_fetched_again_only_for_who_wants_it_fresh() {
    let registry = Registry::saying(|nth| nth).await;
    registry.read(Age::Kept).await.unwrap();
    registry.grows_old();

    let kept = registry.read(Age::Kept).await;
    let fresh = registry.read(Age::Fresh).await;

    assert_eq!((kept, fresh), (Ok(0.into()), Ok(1.into())));
}

#[tokio::test]
async fn a_failure_is_kept_for_a_page_and_never_for_an_install() {
    let registry = Registry::saying(|nth| nth).await;
    registry.status.store(503, Ordering::SeqCst);

    let first = registry.read(Age::Kept).await;
    let kept = registry.read(Age::Kept).await;
    registry.status.store(200, Ordering::SeqCst);
    let fresh = registry.read(Age::Fresh).await;

    assert!(first.unwrap_err().contains("503"));
    assert!(kept.unwrap_err().contains("503"));
    assert_eq!((fresh, registry.asked()), (Ok(1.into()), 2));
}

#[tokio::test]
async fn an_old_document_is_read_again_behind_and_a_change_is_told() {
    let registry = Registry::saying(|nth| nth.min(1)).await;
    registry.read(Age::Kept).await.unwrap();

    let while_fresh = registry.supervisor.read_catalogs_again().await;
    registry.grows_old();
    let changed = registry.supervisor.read_catalogs_again().await;
    let now = registry.read(Age::Kept).await;
    registry.grows_old();
    let same = registry.supervisor.read_catalogs_again().await;

    assert_eq!((while_fresh, changed, same), (false, true, false));
    assert_eq!((now, registry.asked()), (Ok(1.into()), 3));
}

#[tokio::test]
async fn a_document_nobody_asked_for_in_a_day_is_let_go() {
    let registry = Registry::saying(|nth| nth).await;
    registry.read(Age::Kept).await.unwrap();
    registry.was_read_and_asked_for(KEPT_FOR, KEPT_FOR);

    let changed = registry.supervisor.read_catalogs_again().await;

    assert!(!changed);
    assert_eq!(registry.asked(), 1);
    assert!(registry.supervisor.documents.kept().is_empty());
}

#[tokio::test]
async fn reading_a_document_again_does_not_count_as_being_asked_for_it() {
    let registry = Registry::saying(|nth| nth).await;
    registry.read(Age::Kept).await.unwrap();
    let hour = Duration::from_secs(3600);
    registry.was_read_and_asked_for(hour, hour);

    registry.supervisor.read_catalogs_again().await;

    let kept = registry.supervisor.documents.kept();
    assert!(kept[&registry.url].asked_at.elapsed() >= hour);
}

#[tokio::test]
async fn a_document_asked_for_again_is_kept_for_another_day() {
    let registry = Registry::saying(|nth| nth).await;
    registry.read(Age::Kept).await.unwrap();
    registry.was_read_and_asked_for(KEPT_FOR, KEPT_FOR);
    registry.read(Age::Kept).await.unwrap();

    let changed = registry.supervisor.read_catalogs_again().await;

    assert!(changed);
    assert_eq!(registry.asked(), 2);
}

#[tokio::test]
async fn one_reading_again_at_a_time() {
    let registry = Registry::saying(|nth| nth).await;
    registry.read(Age::Kept).await.unwrap();
    registry.grows_old();
    let _busy = registry.supervisor.documents.reading_again.lock().await;

    let changed = registry.supervisor.read_catalogs_again().await;

    assert!(!changed);
    assert_eq!(registry.asked(), 1);
}
