use kroma::prelude::*;
use kroma::serde_json::json;
use kroma::testing::TestApp;

use crate::notes::Note;
use crate::__STRUCT__;

fn app() -> TestApp {
    TestApp::new(__STRUCT__).signed_in(User::fixture().named("sam"))
}

#[kroma::test]
async fn a_note_is_listed_with_who_wrote_it() {
    let app = app();

    app.post("/notes", json!({ "body": "call the plumber" })).await.expect(200);
    let notes: Vec<Note> = app.get("/notes").await.json();

    assert_eq!(notes[0].author, "sam");
    assert_eq!(notes[0].body, "call the plumber");
}

#[kroma::test]
async fn a_removed_note_is_gone() {
    let app = app();
    let note: Note = app.post("/notes", json!({ "body": "buy milk" })).await.json();

    app.delete(&format!("/notes/{}", note.id)).await.expect(204);
    let notes: Vec<Note> = app.get("/notes").await.json();

    assert_eq!(notes.len(), 0);
}

#[kroma::test]
async fn nobody_reads_the_notes_without_an_account() {
    app().anonymous().get("/notes").await.expect(401);
}
