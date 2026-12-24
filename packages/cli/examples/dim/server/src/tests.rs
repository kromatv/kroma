use kroma::serde_json::json;
use kroma::testing::{FakeUpstream, Received, TestApp};

use crate::Dim;

fn lamps() -> FakeUpstream {
    FakeUpstream::local()
        .post("/dark", |_: &Received| json!({}))
        .post("/bright", |_: &Received| json!({}))
}

fn app(lamps: &FakeUpstream) -> TestApp {
    TestApp::new(Dim).with_settings(json!({
        "dark": format!("{}/dark", lamps.url()),
        "bright": format!("{}/bright", lamps.url()),
    }))
}

#[kroma::test]
async fn the_lamps_go_down_with_the_film_and_up_at_a_pause() {
    let lamps = lamps();
    let app = app(&lamps);

    for topic in ["viewing.started", "viewing.paused"] {
        app.emit(topic, json!({ "home": true })).await.unwrap();
    }

    let calls = lamps.requests();
    assert_eq!(calls[0].path(), "/dark");
    assert_eq!(calls[1].path(), "/bright");
}

#[kroma::test]
async fn a_film_on_a_train_leaves_the_living_room_alone() {
    let lamps = lamps();
    let app = app(&lamps);

    let away = json!({ "home": false });
    app.emit("viewing.started", away).await.unwrap();

    assert!(lamps.requests().is_empty());
}
