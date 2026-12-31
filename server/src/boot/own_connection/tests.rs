use std::net::SocketAddr;

use axum::extract::ConnectInfo;
use axum::routing::get;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;

use super::*;

async fn on_its_own(version: Version) -> Result<&'static str, Response> {
    only_on_its_own(version)?;
    Ok("a lane")
}

async fn whoever_asks(ConnectInfo(from): ConnectInfo<SocketAddr>) -> String {
    from.ip().to_string()
}

async fn listening() -> SocketAddr {
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    listener.set_nonblocking(true).unwrap();
    let address = listener.local_addr().unwrap();
    let app = Router::new()
        .route("/lane", get(on_its_own))
        .route("/whoever", get(whoever_asks));
    tokio::spawn(axum_server::from_tcp(listener).unwrap().serve(served(app)));
    address
}

#[expect(
    clippy::disallowed_methods,
    reason = "the test calls the listener it has just opened"
)]
async fn connected(address: SocketAddr) -> TcpStream {
    TcpStream::connect(address).await.unwrap()
}

async fn over_http2(address: SocketAddr, path: &str) -> Result<StatusCode, h2::Error> {
    let (client, connection) = h2::client::handshake(connected(address).await).await.unwrap();
    tokio::spawn(connection);
    let asked = axum::http::Request::get(format!("http://nas.local{path}"));
    let mut client = client.ready().await?;
    let (answer, _) = client.send_request(asked.body(()).unwrap(), true)?;
    Ok(answer.await?.status())
}

async fn over_http1(address: SocketAddr, path: &str) -> String {
    let mut stream = connected(address).await;
    let asked = format!("GET {path} HTTP/1.1\r\nhost: nas.local\r\nconnection: close\r\n\r\n");
    stream.write_all(asked.as_bytes()).await.unwrap();
    let mut answer = String::new();
    stream.read_to_string(&mut answer).await.unwrap();
    answer
}

#[tokio::test]
async fn a_request_for_a_connection_of_its_own_is_told_to_ask_again_over_http_1() {
    let address = listening().await;

    let refused = over_http2(address, "/lane").await.unwrap_err();
    let answered = over_http1(address, "/lane").await;

    assert_eq!(refused.reason(), Some(Reason::HTTP_1_1_REQUIRED));
    assert!(answered.starts_with("HTTP/1.1 200 OK"), "{answered}");
    assert!(answered.ends_with("a lane"), "{answered}");
}

#[tokio::test]
async fn any_other_request_is_answered_over_http_2_and_knows_who_asks() {
    let address = listening().await;

    let shared = over_http2(address, "/whoever").await.unwrap();
    let alone = over_http1(address, "/whoever").await;

    assert_eq!(shared, StatusCode::OK);
    assert!(alone.ends_with("127.0.0.1"), "{alone}");
}

#[test]
fn a_reset_says_what_it_is_for() {
    let AskedAgain(why) = or_reset(Ok(only_on_its_own(Version::HTTP_2).unwrap_err())).unwrap_err();

    let said = AskedAgain(why).to_string();

    assert_eq!(said, "this answer goes out on a connection of its own");
}
