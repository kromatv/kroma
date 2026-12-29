use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Barrier;
use std::time::Duration;

use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use kroma_engine::model::Category;
use kroma_engine::point::Point;
use kroma_engine::services::direct::FROM_OUTSIDE_KEY;
use kroma_engine::services::jobs::{JobContext, JobKey};
use kroma_media::hls::{Asked, AudioMode, StreamMode, VideoMode};
use kroma_media::VideoEngine;
use kroma_testing::TempDir;
use serde_json::json;
use tokio::sync::{oneshot, Notify};
use tower::ServiceExt;

use super::*;
use crate::api::test_support::{
    TestApp, echo_answering, point_store_at, store_settings, test_app, test_app_served_at,
    test_app_with_embedder,
};

fn quiet_app() -> TestApp {
    let t = test_app();
    store_settings(&t, &[("moduleAutoUpdate", json!(false))]);
    t
}

fn serving(t: &TestApp) -> Serving {
    Serving::ready(t.state.clone(), t.supervisor.clone(), FirstPass::read())
}

async fn status_of(url: String) -> anyhow::Result<u16> {
    let asked = move || {
        kroma_http::Loopback::new()
            .get(&url)
            .map(|answer| answer.status)
    };
    tokio::task::spawn_blocking(asked).await?
}

async fn page_on_plain_http(serving: &Serving) -> StatusCode {
    let app = serving.redirecting().unwrap_or(serving.app.clone());
    let page = Request::get("/films")
        .header(header::HOST, "nas.local:4040")
        .body(Body::empty())
        .unwrap();
    app.oneshot(page).await.unwrap().status()
}

#[tokio::test]
async fn a_port_another_program_holds_is_named_in_the_refusal() {
    let holding = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let taken = holding.local_addr().unwrap();

    let refused = listen(taken).await.unwrap_err();

    assert_eq!(refused.to_string(), format!("failed to bind {taken}"));
}

#[tokio::test(flavor = "multi_thread")]
async fn a_call_made_while_the_server_still_starts_is_answered_once_it_has() {
    let listener = listen("127.0.0.1:0".parse().unwrap()).await.unwrap();
    let health = format!("http://{}/api/health", listener.local_addr().unwrap());
    let early = tokio::spawn(status_of(health));
    let t = quiet_app();
    let (stop, asked) = oneshot::channel::<()>();

    let served = tokio::spawn(serving(&t).until(listener, async move {
        let _ = asked.await;
    }));
    let answered = early.await.unwrap();
    stop.send(()).unwrap();

    assert_eq!(answered.unwrap(), 200);
    assert!(served.await.unwrap().is_ok());
}

#[tokio::test(flavor = "multi_thread")]
async fn the_api_answers_until_the_stop_is_asked_for_and_the_port_closes() {
    let t = quiet_app();
    let listener = listen("127.0.0.1:0".parse().unwrap()).await.unwrap();
    let health = format!("http://{}/api/health", listener.local_addr().unwrap());
    let (stop, asked) = oneshot::channel::<()>();
    let served = tokio::spawn(serving(&t).until(listener, async move {
        let _ = asked.await;
    }));

    let answered = status_of(health.clone()).await;
    let called_back = t.supervisor.host_socket().exists();
    stop.send(()).unwrap();
    let ended = served.await.unwrap();

    assert_eq!(answered.unwrap(), 200);
    assert!(
        called_back,
        "the modules can call back while the server runs"
    );
    assert!(ended.is_ok());
    assert!(status_of(health).await.is_err());
    assert!(!t.supervisor.host_socket().exists());
}

fn until_cancelled(job: &JobContext) {
    while !job.cancelled() {
        std::thread::sleep(Duration::from_millis(5));
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn the_api_answers_until_the_last_job_has_ended() {
    let t = quiet_app();
    let (cut_short, last_line) = (Arc::new(Notify::new()), Arc::new(Barrier::new(2)));
    let (told, held) = (cut_short.clone(), last_line.clone());
    let slow = move |job: &JobContext| {
        until_cancelled(job);
        told.notify_one();
        held.wait();
        Ok(())
    };
    let jobs = &t.state.jobs;
    jobs.register_remote("test.slow", Category::Maintenance, None, Arc::new(slow));
    jobs.trigger(t.state.clone(), JobKey("test.slow"), "manual").unwrap();
    let listener = listen("127.0.0.1:0".parse().unwrap()).await.unwrap();
    let health = format!("http://{}/api/health", listener.local_addr().unwrap());

    let served = tokio::spawn(serving(&t).until(listener, async {}));
    cut_short.notified().await;
    let answered = status_of(health.clone()).await;
    last_line.wait();
    let ended = served.await.unwrap();

    assert_eq!(answered.unwrap(), 200);
    assert!(ended.is_ok());
    assert!(status_of(health).await.is_err());
}

async fn opened_film(t: &TestApp) -> TempDir {
    let folder = kroma_testing::temp_dir("serve-film");
    let film = kroma_testing::film(folder.path());
    let asked = Asked {
        item_id: "film",
        input: film.to_str().unwrap(),
        opener: None,
        audio: 0,
        mode: StreamMode::new(VideoMode::Copy, AudioMode::Copy),
        anchor: 0,
        source: None,
        engine: VideoEngine::Ffmpeg,
        speech: None,
    };
    t.state.hls.master(asked).await.unwrap();
    folder
}

#[tokio::test(flavor = "multi_thread")]
async fn a_server_that_stops_leaves_no_film_being_remuxed() {
    let t = quiet_app();
    let _film = opened_film(&t).await;
    let listener = listen("127.0.0.1:0".parse().unwrap()).await.unwrap();
    let before = t.state.hls.live().await.len();

    let ended = serving(&t).until(listener, async {}).await;

    assert!(ended.is_ok());
    assert_eq!(before, 1);
    assert!(t.state.hls.live().await.is_empty());
}

#[tokio::test(flavor = "multi_thread")]
async fn the_way_in_from_the_internet_opens_beside_a_server_whose_own_https_is_off() {
    let t = quiet_app();
    let free = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let port = free.local_addr().unwrap().port().to_string();
    drop(free);
    store_settings(&t, &[(FROM_OUTSIDE_KEY, json!(true)), ("httpsPort", json!(port))]);
    let listener = listen("127.0.0.1:0".parse().unwrap()).await.unwrap();
    let (stop, asked) = oneshot::channel::<()>();
    let served = tokio::spawn(serving(&t).until(listener, async move {
        let _ = asked.await;
    }));

    let opened = tokio::time::timeout(Duration::from_secs(10), async {
        while !t.state.direct.has_door() {
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
    })
    .await;
    stop.send(()).unwrap();

    assert!(opened.is_ok());
    assert!(served.await.unwrap().is_ok());
}

#[tokio::test(flavor = "multi_thread")]
async fn a_server_that_starts_learns_its_public_address_before_anyone_asks() {
    let t = test_app_served_at(None, Some(&echo_answering("203.0.113.7\n").await));
    store_settings(&t, &[("moduleAutoUpdate", json!(false))]);
    let at_home = || {
        let house = t.state.direct.household(&t.state.settings);
        house.holds("203.0.113.7")
    };

    start_after(FirstPass::read(), t.state.clone(), t.supervisor.clone()).await;
    let learned = tokio::time::timeout(Duration::from_secs(10), async {
        while !at_home() {
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
    })
    .await;

    assert!(learned.is_ok());
}

#[tokio::test(flavor = "multi_thread")]
async fn the_homes_are_built_ahead_once_the_modules_are_up() {
    let asked = Arc::new(AtomicUsize::new(0));
    let counted = asked.clone();
    let t = test_app_with_embedder(Point::stub("embedder", move |method, _| {
        counted.fetch_add(1, Ordering::SeqCst);
        Some(if method == "meta" { json!({ "dim": 1 }) } else { json!([1.0]) })
    }));
    store_settings(&t, &[("moduleAutoUpdate", json!(false))]);
    crate::db::touch_last_seen(&t.state.db, &t.user_id).unwrap();

    start_modules(&t.state, &t.supervisor);
    let built = tokio::time::timeout(Duration::from_secs(30), async {
        while asked.load(Ordering::SeqCst) == 0 {
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
    })
    .await;

    assert!(built.is_ok());
}

#[tokio::test(flavor = "multi_thread")]
async fn a_server_told_to_stop_while_its_modules_start_sets_nothing_more_going() {
    let t = quiet_app();
    let held = Arc::strong_count(&t.supervisor);
    t.supervisor.stop_all();

    start_modules(&t.state, &t.supervisor);
    let let_go = tokio::time::timeout(Duration::from_secs(10), async {
        while Arc::strong_count(&t.supervisor) > held {
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
    })
    .await;

    assert!(let_go.is_ok());
}

#[tokio::test]
async fn a_start_looks_for_newer_modules_unless_the_admin_turned_that_off() {
    let t = quiet_app();
    let registry = listen("127.0.0.1:0".parse().unwrap()).await.unwrap();
    let address = registry.local_addr().unwrap();
    point_store_at(&t, &format!("http://{address}/registry.json"));
    let looked_within = |time| tokio::time::timeout(time, registry.accept());

    spawn_module_auto_update(&t.state, &t.supervisor);
    let while_off = looked_within(Duration::from_millis(100)).await;
    store_settings(&t, &[("moduleAutoUpdate", json!(true))]);
    spawn_module_auto_update(&t.state, &t.supervisor);
    let once_on = looked_within(Duration::from_secs(10)).await;

    assert!(while_off.is_err());
    assert!(once_on.is_ok());
}

#[tokio::test]
async fn plain_http_serves_the_app_unless_the_admin_sends_it_on_to_https() {
    let t = quiet_app();
    store_settings(&t, &[("httpsEnabled", json!(true))]);
    let beside = page_on_plain_http(&serving(&t)).await;
    store_settings(&t, &[("httpsRedirect", json!(true))]);

    let sent_on = page_on_plain_http(&serving(&t)).await;

    assert_ne!(beside, StatusCode::TEMPORARY_REDIRECT);
    assert_eq!(sent_on, StatusCode::TEMPORARY_REDIRECT);
}

#[tokio::test]
async fn the_certificate_is_offered_only_where_https_is_on() {
    let t = quiet_app();
    let asked = || Request::get(CERT_ROUTE).body(Body::empty()).unwrap();
    let off = serving(&t).app.oneshot(asked()).await.unwrap();
    store_settings(&t, &[("httpsEnabled", json!(true))]);

    let on = serving(&t).app.oneshot(asked()).await.unwrap();

    assert_ne!(
        off.headers().get(header::CONTENT_TYPE),
        Some(&"application/x-pem-file".parse().unwrap())
    );
    assert_eq!(on.headers()[header::CONTENT_TYPE], "application/x-pem-file");
}

#[cfg(unix)]
#[tokio::test]
async fn a_module_reaches_the_host_callbacks_on_the_cores_socket_and_no_route_a_client_reaches() {
    let t = test_app();
    let socket = t.supervisor.host_socket();
    let base = kroma_http::loopback::unix_url(&socket);
    let seam = open_seam(&t.state, &t.supervisor, Arc::default());

    let (callback, client_route) = tokio::task::spawn_blocking(move || {
        let callback = kroma_http::Loopback::new()
            .header("authorization", "Bearer test-host-token")
            .get(&format!("{base}/api/_host/enabled?id=tv.kroma.vpn"))
            .map(|resp| resp.status);
        let client_route = kroma_http::Loopback::new()
            .get(&format!("{base}/api/auth/config"))
            .map(|resp| resp.status);
        (callback.unwrap(), client_route.unwrap())
    })
    .await
    .unwrap();
    drop(seam);

    assert_eq!(callback, 200);
    assert_eq!(client_route, 404);
    assert!(!socket.exists(), "the socket goes when the server stops");
    let _ = std::fs::remove_dir(socket.parent().unwrap());
}
