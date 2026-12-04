use kroma::http::PeerKey;
use kroma::testing::{FakeUpstream, Received, TestApp};
use serde_json::{Value, json};

pub const SALON_ROOM: &str = "0b1d1c63-5d0e-4a4e-9f0a-1f6e4c1a2b01";
pub const SALON: &str = "8f3c2a10-6b7e-4d5f-9a21-3c4b5d6e7f02";
pub const CINEMA: &str = "2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e04";
pub const RELAX: &str = "9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c05";
pub const APP_KEY: &str = "app-key-1";

pub fn key() -> PeerKey {
    "sha256//v9+tjcU0ZK9Vo8ZREisaGP9SwbxljqP6PDDJ8Ss5ZtM="
        .parse()
        .unwrap()
}

pub fn other_key() -> PeerKey {
    "sha256//AQIDBAUGBwgJCgsMDQ4PEBESExQVFhcYGRobHB0eHyA="
        .parse()
        .unwrap()
}

pub fn answering(registration: Value) -> FakeUpstream {
    FakeUpstream::showing(&key())
        .get(
            "/api/0/config",
            |_: &Received| json!({ "name": "Hue Bridge", "bridgeid": "001788FFFE123456" }),
        )
        .post("/api", move |_: &Received| registration.clone())
}

pub fn bridge() -> FakeUpstream {
    answering(json!([{ "success": { "username": APP_KEY } }]))
        .get("/clip/v2/resource/room", |_: &Received| {
            listed(json!([
                group(
                    SALON_ROOM,
                    "Salon",
                    json!([{ "rid": SALON, "rtype": "grouped_light" }])
                ),
                group("5f4e3d2c-1b0a-4f9e-8d7c-6b5a4f3e2d06", "Cellier", json!([])),
            ]))
        })
        .get("/clip/v2/resource/zone", |_: &Received| {
            listed(json!([group(
                "4d3c2b1a-0f9e-4d8c-7b6a-5f4e3d2c1b07",
                "Cinéma",
                json!([{ "rid": CINEMA, "rtype": "grouped_light" }])
            )]))
        })
        .get("/clip/v2/resource/scene", |_: &Received| {
            listed(json!([{
                "id": RELAX,
                "metadata": { "name": "Relax" },
                "group": { "rid": SALON_ROOM, "rtype": "room" }
            }]))
        })
        .put(
            &format!("/clip/v2/resource/grouped_light/{SALON}"),
            |_: &Received| listed(json!([])),
        )
        .put(
            &format!("/clip/v2/resource/scene/{RELAX}"),
            |_: &Received| listed(json!([])),
        )
}

fn group(id: &str, name: &str, services: Value) -> Value {
    json!({ "id": id, "metadata": { "name": name }, "services": services })
}

fn listed(data: Value) -> Value {
    json!({ "errors": [], "data": data })
}

pub fn address(bridge: &FakeUpstream) -> String {
    bridge.url().trim_start_matches("https://").to_string()
}

pub async fn pair(app: &TestApp, bridge: &FakeUpstream) -> Value {
    app.post("/hue/bridge", json!({ "address": address(bridge) }))
        .await
        .json()
}

pub fn sent_to(bridge: &FakeUpstream, path: &str) -> Vec<Received> {
    bridge
        .requests()
        .into_iter()
        .filter(|call| call.path() == path)
        .collect()
}
