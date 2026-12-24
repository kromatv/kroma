use kroma::prelude::*;
use kroma::serde_json::json;
use kroma::testing::TestApp;

use crate::{Diary, Seen};

async fn after_sintel() -> TestApp {
    let app = TestApp::new(Diary).with_core_rows(
        "items",
        json!([{ "id": "sintel", "title": "Sintel" }]),
    );
    let ana = User::fixture();
    let film = json!({ "userId": ana.id, "itemId": "sintel" });
    app.emit("viewing.ended", film).await.unwrap();
    app.signed_in(ana)
}

#[kroma::test]
async fn a_film_that_ended_is_in_the_diary() {
    let app = after_sintel().await;

    let seen: Vec<Seen> = app.get("/seen").await.json();

    assert_eq!(seen[0].title, "Sintel");
}

#[kroma::test]
async fn what_ana_writes_stays_beside_the_film() {
    let app = after_sintel().await;

    let note = json!({ "id": 1, "text": "The dragon!" });
    app.put("/seen", note).await.expect(204);

    let seen: Vec<Seen> = app.get("/seen").await.json();
    assert_eq!(seen[0].note, "The dragon!");
}

#[kroma::test]
async fn sam_cannot_read_or_change_the_diary_of_ana() {
    let ana = after_sintel().await;
    let sam = ana.signed_in(User::fixture().named("sam"));

    let seen: Vec<Seen> = sam.get("/seen").await.json();
    assert!(seen.is_empty());

    let note = json!({ "id": 1, "text": "Sam was here" });
    sam.put("/seen", note).await.expect(404);
}
