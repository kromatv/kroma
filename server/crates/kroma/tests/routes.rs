use axum::body::{Body, to_bytes};
use axum::http::{Request, header};
use kroma::prelude::*;
use kroma::testing::{StubHost, ctx};
use serde_json::{Value, json};
use tower::ServiceExt;

struct Notes;

impl Module for Notes {
    fn routes(&self) -> Routes {
        routes![list, add, clear, remove, replace].merge(Router::new().route("/health", get(health)))
    }
}

#[kroma::dto]
struct Note {
    item_id: String,
    body: String,
    pinned: Option<bool>,
}

#[kroma::dto]
struct NewNote {
    body: String,
}

#[derive(Serialize, Deserialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
enum Mood {
    #[serde(rename = "ok")]
    Fine,
    RatherBad,
}

#[kroma::dto]
struct Cleared {
    count: u32,
    mood: Option<Mood>,
}

#[kroma::get("/notes/{item}")]
async fn list(user: User, item: String) -> Result<Vec<Note>> {
    Ok(vec![Note {
        item_id: item,
        body: format!("for {}", user.username),
        pinned: None,
    }])
}

#[kroma::post("/notes/{item}")]
async fn add(item: String, note: NewNote) -> Note {
    Note {
        item_id: item,
        body: note.body,
        pinned: Some(false),
    }
}

#[kroma::delete("/notes", requires = "settings.manage")]
async fn clear() -> Cleared {
    Cleared {
        count: 3,
        mood: None,
    }
}

#[kroma::delete("/notes/{item}/{id}")]
async fn remove(id: u32, item: String) -> Result<()> {
    if item == "movie-1" && id == 7 {
        Ok(())
    } else {
        Err(Error::not_found("note.missing"))
    }
}

#[kroma::put("/notes/{item}")]
async fn replace(item: String, note: NewNote) -> Note {
    add(item, note).await
}

async fn health() -> &'static str {
    "ok"
}

fn account(permissions: &[&str]) -> kroma::domain::User {
    serde_json::from_value(json!({
        "id": "ana",
        "email": "ana@example.org",
        "username": "ana",
        "permissions": permissions,
        "libraries": null,
        "createdAt": "2026-01-01T00:00:00Z",
        "hasPin": false,
    }))
    .unwrap()
}

async fn call(permissions: &[&str], method: &str, uri: &str, body: &str) -> (u16, String) {
    let host = ctx(StubHost::new().with_session("tok", account(permissions)));
    let request = Request::builder()
        .method(method)
        .uri(uri)
        .header(header::AUTHORIZATION, "Bearer tok")
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(body.to_owned()))
        .unwrap();
    let response = Notes
        .routes()
        .with_state(host.into())
        .oneshot(request)
        .await
        .unwrap();
    let status = response.status().as_u16();
    let bytes = to_bytes(response.into_body(), 1 << 16).await.unwrap();
    (status, String::from_utf8(bytes.to_vec()).unwrap())
}

fn api() -> Value {
    serde_json::to_value(Notes.routes().api().unwrap()).unwrap()
}

#[tokio::test]
async fn a_route_reads_its_path_parameter_as_a_plain_argument() {
    let (status, body) = call(&[], "GET", "/notes/movie-1", "").await;

    assert_eq!(status, 200);
    assert_eq!(
        serde_json::from_str::<Value>(&body).unwrap(),
        json!([{ "itemId": "movie-1", "body": "for ana", "pinned": null }])
    );
}

#[tokio::test]
async fn a_route_reads_its_json_body_as_a_plain_argument() {
    let (status, body) = call(&[], "POST", "/notes/movie-1", r#"{"body":"rewatch"}"#).await;

    assert_eq!(status, 200);
    assert_eq!(
        serde_json::from_str::<Value>(&body).unwrap(),
        json!({ "itemId": "movie-1", "body": "rewatch", "pinned": false })
    );
}

#[tokio::test]
async fn a_body_missing_a_field_reads_it_as_its_default() {
    let (status, body) = call(&[], "POST", "/notes/movie-1", "{}").await;

    assert_eq!(status, 200);
    assert_eq!(serde_json::from_str::<Value>(&body).unwrap()["body"], "");
}

#[tokio::test]
async fn a_route_refuses_an_account_without_the_permission_it_requires() {
    let refused = call(&[], "DELETE", "/notes", "").await;

    assert_eq!(refused, (403, r#"{"error":"forbidden"}"#.to_owned()));
}

#[tokio::test]
async fn a_route_answers_an_account_holding_the_permission_it_requires() {
    let (status, body) = call(&["settings.manage"], "DELETE", "/notes", "").await;

    assert_eq!(status, 200);
    assert_eq!(
        serde_json::from_str::<Value>(&body).unwrap(),
        json!({ "count": 3, "mood": null })
    );
}

#[tokio::test]
async fn a_route_that_requires_a_permission_refuses_a_caller_with_no_session() {
    let host = ctx(StubHost::new());
    let request = Request::delete("/notes").body(Body::empty()).unwrap();

    let response = Notes
        .routes()
        .with_state(host.into())
        .oneshot(request)
        .await
        .unwrap();

    assert_eq!(response.status().as_u16(), 401);
}

#[tokio::test]
async fn path_parameters_reach_their_arguments_by_name_whatever_their_order() {
    let removed = call(&[], "DELETE", "/notes/movie-1/7", "").await;

    assert_eq!(removed, (204, String::new()));
}

#[tokio::test]
async fn a_route_failing_with_an_error_answers_its_status_and_key() {
    let missing = call(&[], "DELETE", "/notes/movie-1/8", "").await;

    assert_eq!(missing, (404, r#"{"error":"note.missing"}"#.to_owned()));
}

#[tokio::test]
async fn a_plain_axum_route_merged_in_is_served() {
    let answered = call(&[], "GET", "/health", "").await;

    assert_eq!(answered, (200, "ok".to_owned()));
}

#[test]
fn the_table_lists_the_attribute_routes_and_not_the_plain_one() {
    let table = api();

    let routes: Vec<(&str, &str, &str)> = table["routes"]
        .as_array()
        .unwrap()
        .iter()
        .map(|r| {
            (
                r["name"].as_str().unwrap(),
                r["method"].as_str().unwrap(),
                r["path"].as_str().unwrap(),
            )
        })
        .collect();
    assert_eq!(
        routes,
        [
            ("list", "GET", "/notes/{item}"),
            ("add", "POST", "/notes/{item}"),
            ("clear", "DELETE", "/notes"),
            ("remove", "DELETE", "/notes/{item}/{id}"),
            ("replace", "PUT", "/notes/{item}"),
        ]
    );
}

#[test]
fn the_table_describes_what_a_route_takes_and_answers() {
    let table = api();

    let add = &table["routes"][1];
    assert_eq!(
        add["params"],
        json!([{ "name": "item", "schema": { "type": "string" } }])
    );
    assert_eq!(add["body"], json!({ "$ref": "#/types/NewNote" }));
    assert_eq!(add["answer"], json!({ "$ref": "#/types/Note" }));
    assert_eq!(
        table["routes"][0]["answer"],
        json!({ "type": "array", "items": { "$ref": "#/types/Note" } })
    );
    assert_eq!(table["routes"][2]["requires"], "settings.manage");
    assert_eq!(table["routes"][3]["answer"], Value::Null);
}

#[test]
fn a_type_is_described_once_with_its_wire_names() {
    let table = api();

    assert_eq!(
        table["types"]["Note"],
        json!({
            "type": "object",
            "properties": {
                "itemId": { "type": "string" },
                "body": { "type": "string" },
                "pinned": { "anyOf": [{ "type": "boolean" }, { "type": "null" }] }
            },
            "required": ["itemId", "body"]
        })
    );
    assert_eq!(
        table["types"]["Mood"],
        json!({ "enum": ["ok", "ratherBad"] })
    );
}

#[test]
fn a_module_with_only_plain_routes_has_no_table() {
    let routes: Routes = Router::new().route("/health", get(health)).into();

    let table = routes.api();

    assert_eq!(table, None);
}
