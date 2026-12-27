use std::sync::{Arc, Mutex};

use kroma::host::{LanFailure, PinnedAnswer, PinnedRequest};
use kroma::http::{Fetch, PeerKey};
use kroma::prelude::*;
use kroma::testing::{FakeUpstream, StubHost, TestApp};
use serde_json::{Value, json};

use super::fake_bridge::{self, APP_KEY, SALON, address, key, sent_to};
use super::{viewing, viewing_of};
use crate::{LightsModule, bridge, viewing as heard};

type Asked = Arc<Mutex<Vec<PinnedRequest>>>;

fn made(request: &PinnedRequest) -> kroma::anyhow::Result<PinnedAnswer> {
    let key: PeerKey = match &request.key {
        Some(key) => key.parse()?,
        None => Fetch::new().purpose("hue").peer_key(&request.url)?,
    };
    let pinned = request.headers.iter().fold(
        Fetch::new().purpose("hue").pin_key(key.clone()),
        |fetch, (name, value)| fetch.header(name, value.clone()),
    );
    let body: Option<Value> = request
        .body
        .as_deref()
        .map(serde_json::from_str)
        .transpose()?;
    let sent = match (request.method.as_str(), body) {
        ("PUT", Some(body)) => pinned.put_json(&request.url, &body),
        ("POST", Some(body)) => pinned.post_json(&request.url, &body),
        _ => pinned.get(&request.url),
    }?;
    Ok(PinnedAnswer {
        status: sent.status,
        body: sent.text(),
        key: key.to_string(),
    })
}

fn television(
    asked: &Asked,
) -> impl Fn(&PinnedRequest) -> Result<PinnedAnswer, LanFailure> + Send + Sync + 'static {
    let asked = Arc::clone(asked);
    move |request| {
        asked.lock().unwrap().push(request.clone());
        made(request).map_err(|_| LanFailure::Unreachable)
    }
}

fn watched(host: StubHost) -> TestApp {
    TestApp::with_host(LightsModule, host).signed_in(User::fixture())
}

async fn paired_through_the_salon(hue: &FakeUpstream, salon: &Asked) -> TestApp {
    let app = watched(StubHost::with_db("lights-tv").with_television_of("ana", "d1", television(salon)));
    heard::heard(app.ctx(), viewing("viewing.started", Some("d1")))
        .await
        .unwrap();
    app.post(
        "/hue/bridge",
        json!({ "address": address(hue), "television": "d1" }),
    )
    .await
    .expect(200);
    app
}

#[kroma::test]
async fn a_bridge_in_a_televisions_home_is_paired_through_it_with_the_key_it_showed() {
    let hue = fake_bridge::bridge();
    let salon = Asked::default();

    let app = paired_through_the_salon(&hue, &salon).await;
    let kept: Value = app.get("/hue/bridge").await.json();
    let link = bridge::link(&app.ctx(), "ana").await.unwrap().unwrap();
    let asked = salon.lock().unwrap().clone();

    assert_eq!(kept["television"], "d1");
    assert_eq!(kept["televisionName"], "Salon TV");
    assert_eq!(link.peer_key, key());
    assert_eq!(link.app_key, APP_KEY);
    assert_eq!(link.television.as_deref(), Some("d1"));
    assert_eq!(asked.len(), 2);
    assert_eq!(asked[0].key, None);
    assert_eq!(asked[1].key, Some(key().to_string()));
    assert_eq!(
        asked[1].body.as_deref(),
        Some(r#"{"devicetype":"kroma#server"}"#)
    );
}

#[kroma::test]
async fn the_rooms_of_a_bridge_paired_through_a_television_are_read_through_it_with_its_app_key() {
    let hue = fake_bridge::bridge();
    let salon = Asked::default();
    let app = paired_through_the_salon(&hue, &salon).await;

    let groups: Value = app.get("/hue/groups").await.json();
    let rooms = sent_to(&hue, "/clip/v2/resource/room");

    assert_eq!(groups["reachable"], true);
    assert_eq!(groups["groups"][0]["id"], SALON);
    assert_eq!(rooms[0].header("hue-application-key"), Some(APP_KEY));
    assert!(
        salon
            .lock()
            .unwrap()
            .iter()
            .any(|asked| asked.url.ends_with("/resource/zone"))
    );
}

#[kroma::test]
async fn a_rule_plays_through_the_television_that_plays_and_else_through_the_paired_one() {
    let hue = fake_bridge::bridge();
    let (salon, bedroom) = (Asked::default(), Asked::default());
    let host = StubHost::with_db("lights-tv")
        .with_television_of("ana", "d1", television(&salon))
        .with_television_of("ana", "d2", television(&bedroom));
    let app = watched(host);
    for device in ["d1", "d2", "d3"] {
        heard::heard(app.ctx(), viewing("viewing.started", Some(device)))
            .await
            .unwrap();
        app.put("/devices/room", json!({ "id": device, "room": "Salon" }))
        .await
        .expect(204);
    }
    app.post(
        "/hue/bridge",
        json!({ "address": address(&hue), "television": "d1" }),
    )
    .await
    .expect(200);
    app.post(
        "/rules/cinema",
        json!({ "room": "Salon", "light": SALON, "lightName": "Salon" }),
    )
    .await
    .expect(200);
    let played = |asked: &Asked| {
        asked
            .lock()
            .unwrap()
            .iter()
            .filter(|request| request.method == "PUT")
            .count()
    };

    heard::heard(app.ctx(), viewing("viewing.paused", Some("d2")))
        .await
        .unwrap();
    let through_the_bedroom = (played(&salon), played(&bedroom));
    heard::heard(app.ctx(), viewing("viewing.paused", Some("d3")))
        .await
        .unwrap();
    let through_the_paired = (played(&salon), played(&bedroom));

    assert_eq!(through_the_bedroom, (0, 1));
    assert_eq!(through_the_paired, (1, 1));
}

#[kroma::test]
async fn a_television_that_cannot_make_the_request_says_why() {
    let keyless = PinnedAnswer {
        status: 200,
        body: String::new(),
        key: String::new(),
    };
    let failures = [
        (Err(LanFailure::Declined), 403, "lights.televisionDeclined"),
        (Err(LanFailure::Silent), 504, "lights.televisionSilent"),
        (Err(LanFailure::Busy), 504, "lights.televisionSilent"),
        (Err(LanFailure::Absent), 409, "lights.televisionAbsent"),
        (Err(LanFailure::Refused), 400, "lights.privateAddress"),
        (Err(LanFailure::OtherKey), 502, "lights.bridgeUnreachable"),
        (Ok(keyless), 502, "lights.bridgeUnreachable"),
    ];

    for (made, status, problem) in failures {
        let app =
            watched(StubHost::with_db("lights-tv").with_television_of("ana", "d1", move |_| made.clone()));
        let answered = app
            .post(
                "/hue/bridge",
                json!({ "address": "192.168.1.20", "television": "d1" }),
            )
            .await;
        assert_eq!(answered.expect(status).json::<Value>()["error"], problem);
    }
    let elsewhere = watched(StubHost::with_db("lights-tv"))
        .post(
            "/hue/bridge",
            json!({ "address": "192.168.1.20", "television": "d9" }),
        )
        .await;
    assert_eq!(
        elsewhere.expect(409).json::<Value>()["error"],
        "lights.televisionAbsent"
    );
}

#[kroma::test]
async fn the_televisions_listening_are_named_once_one_has_played() {
    let host = StubHost::with_db("lights-tv")
        .with_television_of("ana", "d1", |_| Err(LanFailure::Silent))
        .with_television_of("ana", "d2", |_| Err(LanFailure::Silent))
        .with_television_of("ben", "d3", |_| Err(LanFailure::Silent));
    let app = watched(host);
    heard::heard(app.ctx(), viewing("viewing.started", Some("d1")))
        .await
        .unwrap();

    let listed: Value = app.get("/hue/televisions").await.json();

    assert_eq!(
        listed,
        json!([{ "id": "d1", "name": "Salon TV" }, { "id": "d2", "name": "d2" }])
    );
}

#[kroma::test]
async fn another_accounts_television_is_neither_offered_nor_reached_through() {
    let hue = fake_bridge::bridge();
    let theirs = Asked::default();
    let app = watched(
        StubHost::with_db("lights-tv").with_television_of("ben", "d2", television(&theirs)),
    );
    heard::heard(app.ctx(), viewing_of("ben", "viewing.started", Some("d2")))
        .await
        .unwrap();

    let offered: Value = app.get("/hue/televisions").await.json();
    let refused = app
        .post(
            "/hue/bridge",
            json!({ "address": address(&hue), "television": "d2" }),
        )
        .await;

    assert_eq!(offered, json!([]));
    assert_eq!(
        refused.expect(409).json::<Value>()["error"],
        "lights.televisionAbsent"
    );
    assert!(theirs.lock().unwrap().is_empty());
}
