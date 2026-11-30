use axum::body::{to_bytes, Body};
use axum::http::{header, Request};
use kroma::db::{migrate_store, Run, Step};
use kroma::prelude::*;
use kroma::primitives::now_ms;
use kroma::testing::{ctx, StubHost};
use tower::ServiceExt;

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

async fn whoami(user: Option<User>) -> String {
    user.map_or_else(|| "anyone".to_owned(), |user| user.username.clone())
}

fn ana() -> kroma::domain::User {
    serde_json::from_value(serde_json::json!({
        "id": "ana",
        "email": "ana@example.org",
        "username": "ana",
        "permissions": [],
        "libraries": null,
        "createdAt": "2026-01-01T00:00:00Z",
        "hasPin": false,
    }))
    .unwrap()
}

fn signed_in() -> Ctx {
    let notes = ctx(StubHost::with_db("kroma-notes").with_session("ana-token", ana()));
    migrate_store(
        &notes.store(),
        "tv.kroma.notes",
        Notes.migrations(),
        Notes.steps(),
    )
    .unwrap();
    notes
}

async fn call(notes: &Ctx, request: Request<Body>) -> (StatusCode, String) {
    let response = Notes
        .routes()
        .with_state(notes.clone().into())
        .oneshot(request)
        .await
        .unwrap();
    let status = response.status();
    let body = to_bytes(response.into_body(), 1 << 16).await.unwrap();
    (status, String::from_utf8(body.to_vec()).unwrap())
}

fn as_ana(method: &str, uri: &str, body: &str) -> Request<Body> {
    Request::builder()
        .method(method)
        .uri(uri)
        .header(header::AUTHORIZATION, "Bearer ana-token")
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(body.to_owned()))
        .unwrap()
}

#[tokio::test]
async fn a_note_written_through_a_route_is_read_back_through_another() {
    let notes = signed_in();

    let added = call(
        &notes,
        as_ana("POST", "/notes/movie-1", r#"{"body":"rewatch the ending"}"#),
    )
    .await;
    let (status, listed) = call(&notes, as_ana("GET", "/notes/movie-1", "")).await;

    assert_eq!(added.0, StatusCode::CREATED);
    assert_eq!(status, StatusCode::OK);
    let listed: Vec<serde_json::Value> = serde_json::from_str(&listed).unwrap();
    assert_eq!(listed[0]["body"], "rewatch the ending");
    assert_eq!(listed[0]["pinned"], false);
    assert!(listed[0]["createdAt"].is_i64());
}

#[tokio::test]
async fn a_caller_with_no_session_is_refused_before_the_handler_runs() {
    let notes = signed_in();
    let anonymous = Request::get("/notes/movie-1").body(Body::empty()).unwrap();

    let (status, _) = call(&notes, anonymous).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn a_caller_without_the_permission_a_route_requires_gets_the_host_s_403() {
    let notes = signed_in();

    let refused = call(&notes, as_ana("DELETE", "/notes", "")).await;

    assert_eq!(
        refused,
        (StatusCode::FORBIDDEN, r#"{"error":"forbidden"}"#.to_owned())
    );
}

#[tokio::test]
async fn a_route_that_answers_anyone_still_knows_a_signed_in_caller() {
    let notes = signed_in();
    let anonymous = Request::get("/whoami").body(Body::empty()).unwrap();

    let known = call(&notes, as_ana("GET", "/whoami", "")).await;
    let unknown = call(&notes, anonymous).await;

    assert_eq!(
        (known.1, unknown.1),
        ("ana".to_owned(), "anyone".to_owned())
    );
}
