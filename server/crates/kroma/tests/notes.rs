use axum::body::Body;
use axum::http::{header, Method, Request};
use kroma::db::{Run, Step};
use kroma::prelude::*;
use kroma::primitives::now_ms;
use kroma::serde_json::json;
use kroma::testing::TestApp;

const MIGRATIONS: &str = "CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY,
    user_id TEXT NOT NULL,
    item_id TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL
);";

const STEPS: &[Step] = &[Step {
    name: "0002_notes_pinned",
    run: Run::Sql("ALTER TABLE notes ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0"),
    rebuilds: false,
}];

struct Notes;

impl Module for Notes {
    fn routes(&self) -> Routes {
        Router::new()
            .route("/notes/{item}", get(list).post(add))
            .route("/notes", delete(clear))
            .route("/whoami", get(whoami))
            .route("/echo", put(echo).patch(echo))
            .into()
    }

    fn migrations(&self) -> &'static str {
        MIGRATIONS
    }

    fn steps(&self) -> &'static [Step] {
        STEPS
    }
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Note {
    id: i64,
    body: String,
    pinned: bool,
    created_at: i64,
}

#[derive(Deserialize)]
struct NewNote {
    body: String,
}

async fn list(ctx: Ctx, user: User, Path(item): Path<String>) -> Result<Json<Vec<Note>>> {
    let notes = ctx
        .store()
        .all(
            "SELECT id, body, pinned, created_at FROM notes WHERE user_id = ?1 AND item_id = ?2",
            (user.id.clone(), item),
        )
        .await?;
    Ok(Json(notes))
}

async fn add(
    ctx: Ctx,
    user: User,
    Path(item): Path<String>,
    Json(note): Json<NewNote>,
) -> Result<StatusCode> {
    ctx.store()
        .execute(
            "INSERT INTO notes (user_id, item_id, body, created_at) VALUES (?1, ?2, ?3, ?4)",
            (user.id.clone(), item, note.body, now_ms()),
        )
        .await?;
    Ok(StatusCode::CREATED)
}

async fn clear(ctx: Ctx, user: User) -> Result<StatusCode> {
    user.require(Permission::SettingsManage)?;
    ctx.store().execute("DELETE FROM notes", ()).await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn echo(method: Method, body: String) -> ([(&'static str, String); 1], String) {
    ([("x-method", method.to_string())], body)
}

async fn whoami(user: Option<User>) -> String {
    user.map_or_else(|| "anyone".to_owned(), |user| user.username.clone())
}

#[kroma::test]
async fn a_note_written_through_a_route_is_read_back_through_another() {
    let app = TestApp::new(Notes).signed_in(User::fixture());

    app.post("/notes/movie-1", json!({ "body": "rewatch the ending" }))
        .await
        .expect(201);
    let notes: Vec<Note> = app.get("/notes/movie-1").await.expect(200).json();

    assert_eq!(notes[0].body, "rewatch the ending");
    assert!(!notes[0].pinned);
    assert!(notes[0].created_at > 0);
}

#[kroma::test]
async fn a_caller_with_no_session_is_refused_before_the_handler_runs() {
    let app = TestApp::new(Notes);

    let refused = app.get("/notes/movie-1").await;

    assert_eq!(refused.status(), StatusCode::UNAUTHORIZED);
}

#[kroma::test]
async fn a_caller_without_the_permission_a_route_requires_gets_the_host_s_403() {
    let app = TestApp::new(Notes).signed_in(User::fixture());

    let refused = app.delete("/notes").await.expect(403);

    assert_eq!(refused.text(), r#"{"error":"forbidden"}"#);
}

#[kroma::test]
async fn a_caller_holding_the_permission_reaches_the_route() {
    let app = TestApp::new(Notes).signed_in(User::fixture().with(Permission::SettingsManage));

    app.post("/notes/movie-1", json!({ "body": "a" })).await.expect(201);
    app.delete("/notes").await.expect(204);

    assert_eq!(app.get("/notes/movie-1").await.json::<Vec<Note>>().len(), 0);
}

#[kroma::test]
async fn a_route_that_answers_anyone_still_knows_a_signed_in_caller() {
    let app = TestApp::new(Notes).signed_in(User::fixture().named("sam"));

    let known = app.get("/whoami").await.text();
    let unknown = app.anonymous().get("/whoami").await.text();

    assert_eq!((known.as_str(), unknown.as_str()), ("sam", "anyone"));
}

#[kroma::test]
async fn a_request_built_by_hand_keeps_the_session_it_names() {
    let app = TestApp::new(Notes).signed_in(User::fixture());
    let stranger = Request::get("/whoami")
        .header(header::AUTHORIZATION, "Bearer unknown")
        .body(Body::empty())
        .unwrap();

    let answered = app.send(stranger).await.expect(200);

    assert_eq!(answered.text(), "anyone");
}

#[kroma::test]
async fn what_the_routes_wrote_is_read_back_through_the_module_s_own_database() {
    let app = TestApp::new(Notes).signed_in(User::fixture());

    app.post("/notes/movie-1", json!({ "body": "a" })).await.expect(201);
    let stored: i64 = app
        .ctx()
        .store()
        .one("SELECT COUNT(*) FROM notes WHERE user_id = 'ana'", ())
        .await
        .unwrap();

    assert_eq!(stored, 1);
}

#[kroma::test]
async fn a_put_and_a_patch_carry_their_body_as_json_and_answer_with_their_headers() {
    let app = TestApp::new(Notes);

    let put = app.put("/echo", json!({ "body": "a" })).await;
    let patch = app.patch("/echo", json!({ "body": "b" })).await;

    assert_eq!((put.header("x-method"), put.text().as_str()), (Some("PUT"), r#"{"body":"a"}"#));
    assert_eq!((patch.header("x-method"), patch.text().as_str()), (Some("PATCH"), r#"{"body":"b"}"#));
}

#[kroma::test]
#[should_panic(expected = "GET /whoami answered 200 OK (expected value at line 1 column 1): anyone")]
async fn an_answer_that_is_not_the_json_asked_for_fails_naming_the_call() {
    TestApp::new(Notes).get("/whoami").await.json::<Vec<Note>>();
}

#[kroma::test]
#[should_panic(expected = "GET /notes/movie-1 answered 401 Unauthorized")]
async fn a_status_other_than_the_one_expected_fails_naming_the_call() {
    TestApp::new(Notes).get("/notes/movie-1").await.expect(200);
}
