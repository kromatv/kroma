use std::net::SocketAddr;
use std::sync::{Arc, Mutex};

use axum::extract::ConnectInfo;
use axum::http::{HeaderMap, Uri};
use axum::routing::get;
use axum::Router;

use super::*;

#[derive(Clone, Default)]
struct Seen {
    peers: Arc<Mutex<Vec<SocketAddr>>>,
    targets: Arc<Mutex<Vec<String>>>,
    tokens: Arc<Mutex<Vec<String>>>,
}

async fn tmdb(seen: Seen) -> String {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let base = format!("http://{}/3", listener.local_addr().unwrap());
    let app = Router::new().fallback(get(
        move |ConnectInfo(peer): ConnectInfo<SocketAddr>, uri: Uri, headers: HeaderMap| {
            seen.peers.lock().unwrap().push(peer);
            seen.targets.lock().unwrap().push(uri.to_string());
            let token = headers
                .get("authorization")
                .and_then(|value| value.to_str().ok());
            seen.tokens
                .lock()
                .unwrap()
                .extend(token.map(str::to_string));
            async move { r#"{"id":603}"# }
        },
    ));
    let service = app.into_make_service_with_connect_info::<SocketAddr>();
    tokio::spawn(async move { axum::serve(listener, service).await });
    base
}

fn token() -> String {
    format!("Bearer {}", ["a", "b", "c"].join("."))
}

async fn look_up(url: String, query: Vec<(&'static str, String)>) -> Response {
    tokio::task::spawn_blocking(move || {
        let headers = [("Authorization", token())];
        let ask = Ask {
            purpose: "metadata",
            url: &url,
            headers: &headers,
            query: &query,
            max_time_secs: 5,
        };
        answer(&ask).expect("a direct lookup").expect("an answer")
    })
    .await
    .unwrap()
}

#[tokio::test]
async fn lookups_one_after_another_share_one_connection() {
    let seen = Seen::default();
    let base = tmdb(seen.clone()).await;

    let first = look_up(format!("{base}/movie/603"), Vec::new()).await;
    let second = look_up(format!("{base}/movie/604"), Vec::new()).await;

    assert_eq!((first.status, second.status), (200, 200));
    assert_eq!(second.text(), r#"{"id":603}"#);
    let peers = seen.peers.lock().unwrap().clone();
    assert_eq!(peers.len(), 2);
    assert_eq!(peers[0], peers[1]);
}

#[tokio::test]
async fn a_lookup_carries_its_query_and_its_token() {
    let seen = Seen::default();
    let base = tmdb(seen.clone()).await;

    look_up(
        format!("{base}/movie/603"),
        vec![("language", "fr-FR".to_string())],
    )
    .await;

    assert_eq!(
        seen.targets.lock().unwrap().as_slice(),
        ["/3/movie/603?language=fr-FR"]
    );
    assert_eq!(seen.tokens.lock().unwrap().as_slice(), [token()]);
}

#[tokio::test]
async fn a_host_that_is_not_there_is_an_error_without_its_query() {
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/3/movie/603", listener.local_addr().unwrap());
    drop(listener);

    let failed = tokio::task::spawn_blocking(move || {
        let query = [("api_key", "secret".to_string())];
        let ask = Ask {
            purpose: "metadata",
            url: &url,
            headers: &[],
            query: &query,
            max_time_secs: 5,
        };
        answer(&ask).expect("a direct lookup").unwrap_err()
    })
    .await
    .unwrap();

    assert!(!format!("{failed:#}").contains("secret"), "{failed:#}");
}
