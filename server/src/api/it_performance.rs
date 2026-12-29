use std::time::Duration;

use axum::http::StatusCode;
use kroma_perf::{Measured, profiler};
use kroma_testing::alone;
use serde_json::{Value, json};
use tokio::sync::Mutex;

use crate::api::test_support::test_app;
use crate::boot::profiling::PROFILING_KEY;
use crate::model::Permission;

/// Held by every test that reads or flips the process-wide profiler.
pub(crate) static SERIAL: Mutex<()> = Mutex::const_new(());

fn names(overview: &Value) -> Vec<String> {
    overview["requests"]
        .as_array()
        .unwrap()
        .iter()
        .map(|row| row["name"].as_str().unwrap().to_string())
        .collect()
}

#[tokio::test]
async fn a_request_answers_with_its_server_timing() {
    let _serial = SERIAL.lock().await;
    let t = test_app();

    let (status, headers, _) = t.owner().get_with("/api/libraries", &[]).await;

    assert_eq!(status, StatusCode::OK);
    let timing = headers["server-timing"].to_str().unwrap();
    assert!(timing.starts_with("total;dur="), "{timing}");
    assert_eq!(headers["timing-allow-origin"], "*");
}

#[tokio::test]
async fn what_a_module_asks_of_the_core_is_measured_and_its_cost_told_to_nobody() {
    let _serial = SERIAL.lock().await;
    let t = test_app();

    let (status, headers, _) = t
        .module("test-host-token")
        .get_with("/api/_host/enabled?id=tv.kroma.vpn", &[])
        .await;

    let (_, overview) = t.owner().get("/api/admin/performance?window=1h").await;
    let names = names(&overview);
    assert_eq!(status, StatusCode::OK);
    assert!(!headers.contains_key("server-timing"));
    assert!(
        names.contains(&"GET /api/_host/enabled".to_string()),
        "{names:?}"
    );
}

#[tokio::test]
async fn the_overview_names_a_route_by_its_template_even_under_the_admin_nest() {
    let _serial = SERIAL.lock().await;
    let t = test_app();
    t.owner().get("/api/admin/server").await;
    t.owner().get("/api/items/no-such-item").await;

    let (status, overview) = t.owner().get("/api/admin/performance?window=1h").await;

    assert_eq!(status, StatusCode::OK);
    let names = names(&overview);
    assert!(
        names.contains(&"GET /api/admin/server".to_string()),
        "{names:?}"
    );
    assert!(
        names.contains(&"GET /api/items/{id}".to_string()),
        "{names:?}"
    );
    assert_eq!(overview["window"], "1h");
}

#[tokio::test]
async fn reading_the_measurements_needs_an_admin() {
    let _serial = SERIAL.lock().await;
    let t = test_app();
    let (_, member) = t.member("viewer");

    let (status, _) = t.signed_in(&member).get("/api/admin/performance").await;

    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn switching_profiling_needs_the_settings_capability() {
    let _serial = SERIAL.lock().await;
    let t = test_app();
    let (_, reader) = t.account("reports", &[Permission::ReportsManage]);

    let (status, _) = t
        .signed_in(&reader)
        .put(
            "/api/admin/performance/enabled",
            json!({ "enabled": false }),
        )
        .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn a_switched_off_server_sends_no_timing_and_remembers_the_choice() {
    let _serial = SERIAL.lock().await;
    let t = test_app();

    let (status, _) = t
        .owner()
        .put(
            "/api/admin/performance/enabled",
            json!({ "enabled": false }),
        )
        .await;
    let (_, headers, _) = t.owner().get_with("/api/libraries", &[]).await;
    let stored = t.state.settings.get_bool(PROFILING_KEY);
    t.owner()
        .put("/api/admin/performance/enabled", json!({ "enabled": true }))
        .await;

    assert_eq!(status, StatusCode::OK);
    assert!(!headers.contains_key("server-timing"));
    assert!(!stored);
}

#[tokio::test]
async fn the_export_is_one_json_record_per_line_opened_by_its_meta() {
    let _serial = SERIAL.lock().await;
    let t = test_app();
    t.owner().get("/api/libraries").await;

    let (status, body) = t
        .owner()
        .text("GET", "/api/admin/performance/export?window=1h", None)
        .await;

    assert_eq!(status, StatusCode::OK);
    let records: Vec<Value> = body
        .lines()
        .map(|line| serde_json::from_str(line).unwrap())
        .collect();
    assert_eq!(records[0]["type"], "meta");
    assert_eq!(records[0]["source"]["product"], "KROMA");
    assert!(
        records
            .iter()
            .any(|r| r["type"] == "request" && r["name"] == "GET /api/libraries")
    );
}

#[tokio::test]
async fn a_made_up_module_id_is_named_by_the_route_template() {
    let _serial = SERIAL.lock().await;
    let t = test_app();
    t.owner().get("/api/module/made.up.module/anything").await;

    let (_, overview) = t.owner().get("/api/admin/performance?window=1h").await;

    let names = names(&overview);
    assert!(
        names.contains(&"GET /api/module/{id}/{*rest}".to_string()),
        "{names:?}"
    );
    assert!(names.iter().all(|name| !name.contains("made.up.module")));
}

fn a_slow_request() -> String {
    let scope = profiler().request("GET", "/test/slow-drawer").unwrap();
    let entered = scope.enter();
    for _ in 0..20 {
        profiler().record(Measured {
            kind: "sql",
            label: "SELECT id FROM items WHERE id = ?1",
            origin: Some("core"),
            elapsed: Duration::from_micros(50),
        });
    }
    drop(entered);
    profiler().finish(&scope, Some(200), None);
    scope.id().to_string()
}

#[tokio::test]
async fn a_slow_request_is_listed_and_opens_with_its_waterfall() {
    let _serial = SERIAL.lock().await;
    let t = test_app();
    let id = a_slow_request();

    let (_, listed) = t.owner().get("/api/admin/performance/slow?window=1h").await;
    let (status, one) = t
        .owner()
        .get(&format!("/api/admin/performance/slow/{id}"))
        .await;
    let (missing, _) = t.owner().get("/api/admin/performance/slow/not-an-id").await;

    assert!(
        listed["requests"]
            .as_array()
            .unwrap()
            .iter()
            .any(|r| r["id"] == id)
    );
    assert_eq!(status, StatusCode::OK);
    assert_eq!(one["waterfall"].as_array().unwrap().len(), 20);
    assert_eq!(missing, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_core_statement_has_a_query_plan() {
    let _serial = SERIAL.lock().await;
    let t = test_app();
    let id = a_slow_request();
    let (_, one) = t
        .owner()
        .get(&format!("/api/admin/performance/slow/{id}"))
        .await;
    let key = one["waterfall"][0]["key"].as_str().unwrap().to_string();

    let (status, plan) = t
        .owner()
        .get(&format!("/api/admin/performance/segments/{key}/plan"))
        .await;
    let (unknown, _) = t
        .owner()
        .get("/api/admin/performance/segments/1/plan")
        .await;

    assert_eq!(status, StatusCode::OK);
    assert!(
        plan["plan"]
            .as_array()
            .is_some_and(|steps| !steps.is_empty()),
        "{plan}"
    );
    assert_eq!(unknown, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn an_admin_reads_what_holds_the_server_s_memory() {
    let t = test_app();

    let (status, memory) = t.owner().get("/api/admin/performance/memory").await;

    assert_eq!(status, StatusCode::OK);
    assert!(memory["sqlite"]["bytes"].as_u64().unwrap() > 0, "{memory}");
    assert!(memory["modules"].is_array(), "{memory}");
    #[cfg(target_os = "linux")]
    assert!(
        memory["allocator"]["bytes"].as_u64().unwrap() > 0,
        "{memory}"
    );
}

#[tokio::test]
async fn reading_the_memory_needs_an_admin() {
    let t = test_app();
    let (_, member) = t.member("memory-viewer");

    let (status, _) = t
        .signed_in(&member)
        .get("/api/admin/performance/memory")
        .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn profiling_the_environment_forbids_is_not_switched_on() {
    let test = "api::it_performance::profiling_the_environment_forbids_is_not_switched_on";
    if let Some(mut forbidden) = alone(test) {
        let ran = forbidden.env("KROMA_PROFILING", "off").status().unwrap();
        assert!(ran.success());
        return;
    }
    let t = test_app();

    let (status, _) = t
        .owner()
        .put("/api/admin/performance/enabled", json!({ "enabled": true }))
        .await;

    assert_eq!(status, StatusCode::CONFLICT);
}
