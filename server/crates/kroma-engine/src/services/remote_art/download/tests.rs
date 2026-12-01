use std::net::SocketAddr;
use std::sync::{Arc, Mutex};

use axum::extract::ConnectInfo;
use axum::routing::get;
use axum::Router;

use super::*;
use crate::test_support::recording_server::RecordingServer;

struct Provider {
    base: String,
    peers: Arc<Mutex<Vec<SocketAddr>>>,
}

async fn provider(body: Vec<u8>) -> Provider {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let base = format!("http://{}/", listener.local_addr().unwrap());
    let peers = Arc::new(Mutex::new(Vec::new()));
    let seen = Arc::clone(&peers);
    let app = Router::new().fallback(get(move |ConnectInfo(peer): ConnectInfo<SocketAddr>| {
        seen.lock().unwrap().push(peer);
        let body = body.clone();
        async move { body }
    }));
    let service = app.into_make_service_with_connect_info::<SocketAddr>();
    tokio::spawn(async move { axum::serve(listener, service).await });
    Provider { base, peers }
}

impl Provider {
    fn image(&self, name: &str) -> String {
        format!("{}{name}", self.base)
    }
}

#[tokio::test]
async fn images_asked_one_after_another_share_one_connection() {
    let dir = kroma_testing::temp_dir("remote-art-kept-connection");
    let provider = provider(b"the poster".to_vec()).await;

    let first = save(&provider.image("w342/a.jpg"), &dir.path().join("a")).await;
    let second = save(&provider.image("w342/b.jpg"), &dir.path().join("b")).await;

    assert!(first && second);
    assert_eq!(std::fs::read(dir.path().join("b")).unwrap(), b"the poster");
    let peers = provider.peers.lock().unwrap().clone();
    assert_eq!(peers.len(), 2);
    assert_eq!(peers[0], peers[1]);
}

#[tokio::test]
async fn an_image_over_the_size_ceiling_is_refused() {
    let dir = kroma_testing::temp_dir("remote-art-too-large");
    let too_large = usize::try_from(MAX_BYTES).unwrap() + 1;
    let provider = provider(vec![0; too_large]).await;
    let tmp = dir.path().join("huge");

    let saved = save(&provider.image("original/huge.png"), &tmp).await;

    assert!(!saved);
}

#[tokio::test]
async fn a_provider_that_cannot_be_reached_saves_nothing() {
    let dir = kroma_testing::temp_dir("remote-art-unreachable");
    let tmp = dir.path().join("a");

    let saved = save("http://127.0.0.1:9/w342/a.jpg", &tmp).await;

    assert!(!saved);
    assert!(!tmp.exists());
}

#[tokio::test]
async fn the_curl_road_still_downloads_an_image() {
    let dir = kroma_testing::temp_dir("remote-art-curl");
    let provider = RecordingServer::replying(200, "the poster");
    let tmp = dir.path().join("a");

    let saved = through_curl(&format!("{}/t/p/w342/a.jpg", provider.base()), &tmp).await;

    assert!(saved);
    assert_eq!(std::fs::read_to_string(&tmp).unwrap(), "the poster");
}
