use std::sync::Arc;

use axum::http::StatusCode;
use kroma_tunnel::Standing;
use serde_json::{Value, json};

use crate::api::test_support::{module_answering, raw, store_settings, test_app};
use crate::model::Permission;
use crate::services::network::{FlowReport, FlowRoute};
use crate::services::relay::Signed;

const READS: [&str; 9] = [
    "/api/admin/network/flows",
    "/api/admin/network/summary",
    "/api/admin/network/inbound",
    "/api/admin/network/rules",
    "/api/admin/network/listeners",
    "/api/admin/network/middleware",
    "/api/admin/network/networks",
    "/api/admin/network/public-route",
    "/api/admin/network/relay",
];

fn rules_blocking(purpose: &str) -> Value {
    json!({
        "defaultAction": "allow",
        "rules": [{
            "id": "it-block", "caller": "core", "purpose": purpose, "host": null,
            "action": "block", "note": "Bloqué pour le test"
        }]
    })
}

#[tokio::test]
async fn an_admin_without_the_settings_capability_reaches_no_network_route() {
    let t = test_app();
    let (_id, users_admin) = t.account("users-admin", &[Permission::UsersManage]);

    for uri in READS {
        let (status, _) = t.signed_in(&users_admin).get(uri).await;
        assert_eq!(status, StatusCode::FORBIDDEN, "{uri}");
        let (status, _) = t.signed_out().get(uri).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED, "{uri}");
    }
    let (status, _) = t
        .signed_in(&users_admin)
        .put("/api/admin/network/rules", rules_blocking("stats"))
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn rules_written_read_back_with_the_purposes_the_page_can_offer() {
    let t = test_app();

    let (status, _) = t
        .owner()
        .put("/api/admin/network/rules", rules_blocking("stats"))
        .await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    let (status, body) = t.owner().get("/api/admin/network/rules").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["defaultAction"], json!("allow"));
    assert_eq!(body["rules"][0]["id"], json!("it-block"));
    assert_eq!(body["rules"][0]["note"], json!("Bloqué pour le test"));
    assert!(
        body["purposes"]
            .as_array()
            .unwrap()
            .contains(&json!({ "caller": "core", "purpose": "metadata" }))
    );
}

#[tokio::test]
async fn invalid_rules_are_refused_with_a_code_and_change_nothing() {
    let t = test_app();
    let bad_host = json!({
        "defaultAction": "block",
        "rules": [{ "id": "r", "host": "not a host", "action": "block" }]
    });

    let (status, body) = t.owner().put("/api/admin/network/rules", bad_host).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["code"], json!("invalid_host"));
    let (_, stored) = t.owner().get("/api/admin/network/rules").await;
    assert_eq!(stored["defaultAction"], json!("allow"));
    assert_eq!(stored["rules"], json!([]));
}

#[tokio::test]
async fn a_body_that_is_not_a_rules_document_is_refused() {
    let t = test_app();

    let (status, body) = t
        .owner()
        .put(
            "/api/admin/network/rules",
            json!({ "defaultAction": "sometimes", "rules": [] }),
        )
        .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["code"], json!("invalid_body"));
}

#[tokio::test]
async fn a_rules_body_past_the_size_bound_is_refused_unread() {
    let t = test_app();
    let huge = json!({ "defaultAction": "allow", "rules": [], "pad": "x".repeat(70_000) });

    let (status, _) = t.owner().put("/api/admin/network/rules", huge).await;

    assert_eq!(status, StatusCode::PAYLOAD_TOO_LARGE);
}

#[tokio::test]
async fn a_core_call_the_rules_block_shows_up_in_the_journal_and_the_summary() {
    let t = test_app();
    t.state.network.install().unwrap();
    t.owner()
        .put(
            "/api/admin/network/rules",
            rules_blocking("it-network-blocked"),
        )
        .await;

    let refused = tokio::task::spawn_blocking(|| {
        kroma_http::Fetch::new()
            .purpose("it-network-blocked")
            .get("https://tracker.example/announce?passkey=s3cret")
    })
    .await
    .unwrap();

    let error = refused.unwrap_err().to_string();
    assert!(error.contains(kroma_http::egress::BLOCKED), "{error}");
    let uri = "/api/admin/network/flows?verdict=blocked&purpose=it-network-blocked";
    let (status, body) = t.owner().get(uri).await;
    assert_eq!(status, StatusCode::OK);
    let flow = &body["flows"][0];
    assert!(flow["id"].is_u64(), "{flow}");
    assert_eq!(flow["caller"], json!("core"));
    assert_eq!(flow["host"], json!("tracker.example"));
    assert_eq!(flow["port"], json!(443));
    assert_eq!(flow["route"], json!("blocked"));
    assert_eq!(flow["rule"], json!("it-block"));
    assert!(!flow.to_string().contains("s3cret"));
    let (_, summary) = t.owner().get("/api/admin/network/summary?days=1").await;
    assert!(summary["totals"]["blocked"].as_i64().unwrap() >= 1);
    assert!(
        summary["rows"]
            .as_array()
            .unwrap()
            .iter()
            .any(|row| row["purpose"] == json!("it-network-blocked")
                && row["verdict"] == json!("blocked"))
    );
}

#[tokio::test]
async fn the_summary_for_one_module_holds_that_modules_flows_alone() {
    let t = test_app();
    let today = crate::db::network_flows::day_of(crate::services::jobs::now_ms());
    let tally = |caller: &str, host: &str| crate::db::network_flows::FlowTally {
        day: today,
        caller: caller.into(),
        purpose: "indexer".into(),
        host: host.into(),
        route: "direct".into(),
        verdict: "allowed".into(),
        count: 2,
        bytes_in: 0,
        bytes_out: 0,
        last_at: 1,
    };
    crate::db::network_flows::add(
        &t.state.db,
        &[
            tally("tv.kroma.indexer", "tracker.example"),
            tally("tv.kroma.torznab", "jackett.example"),
        ],
    )
    .unwrap();

    let uri = "/api/admin/network/summary?days=1&caller=tv.kroma.indexer";
    let (status, summary) = t.owner().get(uri).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(summary["totals"]["flows"], json!(2));
    let hosts: Vec<&Value> = summary["rows"]
        .as_array()
        .unwrap()
        .iter()
        .map(|r| &r["host"])
        .collect();
    assert_eq!(hosts, [&json!("tracker.example")]);
}

fn phone_on_the_tunnel() -> [(&'static str, &'static str); 5] {
    [
        ("x-forwarded-for", "203.0.113.9"),
        ("cf-connecting-ip", "203.0.113.9"),
        ("cf-ray", "8f00000000000000-ZRH"),
        ("user-agent", "Kroma/1.0 (iPhone 17 Pro; iOS 26.0)"),
        ("content-length", "12"),
    ]
}

#[tokio::test]
async fn a_client_on_the_tunnel_is_tallied_with_its_address_and_device() {
    let t = test_app();

    raw(
        &t.app,
        "GET",
        "/api/health",
        None,
        None,
        &phone_on_the_tunnel(),
    )
    .await;

    let (status, body) = t.owner().get("/api/admin/network/inbound?days=1").await;
    assert_eq!(status, StatusCode::OK);
    let row = &body["rows"][0];
    assert_eq!(row["address"], json!("203.0.113.9"));
    assert_eq!(row["via"], json!("tunnel"));
    assert_eq!(
        row["userAgent"],
        json!("Kroma/1.0 (iPhone 17 Pro; iOS 26.0)")
    );
    assert_eq!(row["count"], json!(1));
    assert_eq!(row["bytesIn"], json!(12));
    assert!(row["bytesOut"].as_i64().unwrap() > 0, "{row}");
}

#[tokio::test]
async fn this_machine_talking_to_itself_is_not_a_client() {
    let t = test_app();

    t.signed_out().get("/api/health").await;

    let (_, body) = t.owner().get("/api/admin/network/inbound?days=1").await;
    assert_eq!(body["totals"]["requests"], json!(0));
}

#[tokio::test]
async fn a_cf_ray_from_an_untrusted_peer_says_nothing_about_a_tunnel() {
    let t = test_app();
    let mut req = axum::http::Request::builder()
        .uri("/api/health")
        .header("cf-ray", "forged")
        .body(axum::body::Body::empty())
        .unwrap();
    req.extensions_mut()
        .insert(axum::extract::ConnectInfo(std::net::SocketAddr::from((
            [192, 168, 1, 20],
            40000,
        ))));

    tower::ServiceExt::oneshot(t.app.clone(), req)
        .await
        .unwrap();

    let (_, body) = t.owner().get("/api/admin/network/inbound?days=1").await;
    assert_eq!(body["rows"][0]["via"], json!("lan"));
}

fn flow_to(host: &str, purpose: &str) -> FlowReport {
    FlowReport {
        purpose: purpose.to_string(),
        method: "GET".to_string(),
        host: host.to_string(),
        port: 443,
        route: FlowRoute::Direct,
        status: Some(200),
        bytes_in: 0,
        bytes_out: 0,
        duration_ms: 0,
        error: None,
        rule: None,
    }
}

#[tokio::test]
async fn the_flows_route_pages_through_the_journal_and_counts_every_match() {
    let t = test_app();
    for n in 0..3 {
        let flow = flow_to(&format!("host-{n}.example"), "it-network-paged");
        t.state.network.record("core", flow);
    }

    let uri = "/api/admin/network/flows?purpose=it-network-paged&limit=1&offset=1";
    let (status, body) = t.owner().get(uri).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["total"], json!(3));
    assert_eq!(body["flows"].as_array().unwrap().len(), 1);
    assert_eq!(body["flows"][0]["host"], json!("host-1.example"));
}

#[tokio::test]
async fn the_flows_route_keeps_what_every_filter_names_and_reads_a_blank_one_as_none() {
    let t = test_app();
    for (caller, purpose) in [
        ("core", "it-filters"),
        ("tv.x.app", "it-filters"),
        ("core", "it-other"),
    ] {
        let flow = flow_to("Host.example", purpose);
        t.state.network.record(caller, flow);
    }
    let owner = t.owner();
    let found = async |query: &str| {
        let uri = format!("/api/admin/network/flows?{query}");
        owner.get(&uri).await.1["total"].clone()
    };

    assert_eq!(
        found("caller=core&purpose=it-filters&host=%20Host.example").await,
        1
    );
    assert_eq!(found("caller=tv.x.app&purpose=&host=").await, 1);
    assert_eq!(found("caller=&purpose=it-filters&host=%20").await, 2);
}

#[tokio::test]
async fn the_listeners_name_the_cores_own_socket_and_its_exposure() {
    let t = test_app();

    let (status, body) = t.owner().get("/api/admin/network/listeners").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["listeners"][0],
        json!({
            "owner": "core", "protocol": "tcp", "address": "127.0.0.1", "port": 0,
            "purpose": "web", "exposure": "loopback"
        })
    );
}

#[tokio::test]
async fn a_server_that_speaks_https_lists_that_port_too() {
    let t = test_app();
    store_settings(&t, &[("httpsEnabled", json!(true))]);

    let (_, body) = t.owner().get("/api/admin/network/listeners").await;

    let purposes: Vec<_> = body["listeners"].as_array().unwrap().iter().map(|l| &l["purpose"]).collect();
    assert!(purposes.contains(&&json!("web-tls")), "{body}");
}

#[tokio::test]
async fn rules_that_reach_no_database_are_an_error() {
    let t = test_app();
    t.sql("DROP TABLE settings");

    let (status, _) = t.owner().put("/api/admin/network/rules", rules_blocking("tmdb")).await;

    assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR);
}

#[cfg(unix)]
#[tokio::test]
async fn the_socket_modules_call_back_on_is_listed_as_this_machine_only() {
    let t = test_app();

    let (status, body) = t.owner().get("/api/admin/network/listeners").await;

    assert_eq!(status, StatusCode::OK);
    assert!(
        body["listeners"].as_array().unwrap().contains(&json!({
            "owner": "core", "protocol": "unix",
            "address": t.supervisor.host_socket().display().to_string(),
            "purpose": "seam", "exposure": "loopback"
        })),
        "{body}"
    );
}

#[tokio::test]
async fn the_middleware_order_an_admin_sets_is_the_one_read_back() {
    let t = test_app();
    let order = json!({ "middleware": [
        { "module": "tv.example.blocklist", "required": true },
        { "module": "tv.example.router", "required": false },
        { "module": "tv.example.blocklist", "required": false }
    ] });

    let (written, _) = t.owner().put("/api/admin/network/middleware", order).await;
    let (_, read) = t.owner().get("/api/admin/network/middleware").await;

    assert_eq!(written, StatusCode::NO_CONTENT);
    assert_eq!(
        read["middleware"],
        json!([
            { "module": "tv.example.blocklist", "required": true, "answering": false,
              "skipped": 0, "lastSkip": null },
            { "module": "tv.example.router", "required": false, "answering": false,
              "skipped": 0, "lastSkip": null },
        ])
    );
}

#[tokio::test]
async fn an_order_places_at_most_sixty_four_middlewares() {
    let t = test_app();
    let owner = t.owner();
    let written = async |places: usize| {
        let order = vec![json!({ "module": "tv.example.router", "required": false }); places];
        let body = json!({ "middleware": order });
        owner.put("/api/admin/network/middleware", body).await
    };

    let (sixty_four, _) = written(64).await;
    let (more, refusal) = written(65).await;

    assert_eq!(sixty_four, StatusCode::NO_CONTENT);
    assert_eq!(more, StatusCode::BAD_REQUEST);
    assert_eq!(refusal["code"], json!("too_many"));
}

#[tokio::test]
async fn a_middleware_order_that_is_not_one_is_refused_by_name() {
    let t = test_app();

    let (status, body) = t
        .owner()
        .put(
            "/api/admin/network/middleware",
            json!({ "middleware": [{ "name": "tv.example.blocklist" }] }),
        )
        .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["code"], json!("invalid_body"));
}

#[tokio::test]
async fn an_admin_reads_where_the_server_stands_with_its_relay() {
    let t = test_app();
    let uri = "/api/admin/network/relay";
    let host = "abc.kroma.test";

    let (_, off) = t.owner().get(uri).await;
    t.state.relay.stands(Some(host.into()), Standing::Open);
    let (_, unsigned) = t.owner().get(uri).await;
    t.state.relay.signed(Signed::Yes);
    let (_, connected) = t.owner().get(uri).await;

    let address = format!("https://{host}");
    let told = |mut route: serde_json::Value| {
        route["takesNames"] = json!(true);
        route["domain"] = json!(null);
        route
    };
    assert_eq!(off, told(json!({ "state": "off" })));
    assert_eq!(
        unsigned,
        told(json!({ "state": "unsigned", "address": address, "why": null }))
    );
    assert_eq!(
        connected,
        told(json!({ "state": "connected", "address": address }))
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_network_a_module_offers_is_listed_without_its_credentials() {
    let t = test_app();
    module_answering(
        &t,
        ("tv.kroma.stub", "network"),
        Arc::new(|method, _| {
            (method == "network/list").then(|| {
                json!([{
                    "name": "tunnel",
                    "label": "Tunnel",
                    "endpoint": { "address": "127.0.0.1:1080", "username": "u", "password": "p" },
                    "health": { "up": true, "exit": "203.0.113.7" }
                }])
            })
        }),
    );

    let (status, body) = t.owner().get("/api/admin/network/networks").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body,
        json!({ "networks": [{
            "name": "tunnel",
            "label": "Tunnel",
            "carries": { "tcp": true, "udp": false, "dns": false },
            "up": true,
            "exit": "203.0.113.7"
        }] })
    );
}
