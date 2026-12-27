//! The Kromies an account can wear as its picture: the list a picker shows,
//! and their pictures, which the server carries itself.

use axum::extract::{Path, Query};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use serde::Serialize;

use crate::api::error::json_error;
use crate::api::images::ImageQuery;
use crate::model::{avatar_url, AVATAR_ROWS};
use crate::state::SharedState;

/// The pictures only change with the server, so the commit it was built from
/// tells whether the one a client holds is still good.
const TAG: &str = concat!("\"", env!("KROMA_GIT_HASH"), "\"");
const A_WEEK: HeaderValue = HeaderValue::from_static("public, max-age=604800");

pub fn routes() -> Router<SharedState> {
    let avatars = Router::new()
        .route("/", get(list))
        .route("/{name}", get(picture));
    Router::new().nest("/avatars", avatars)
}

#[derive(Serialize)]
struct Row {
    id: &'static str,
    avatars: Vec<Avatar>,
}

#[derive(Serialize)]
struct Avatar {
    id: &'static str,
    url: String,
}

/// `GET /api/avatars` → `{ rows: [{ id, avatars: [{ id, url }] }] }`, open like
/// the pictures: a person picks one before their account exists.
async fn list() -> Json<serde_json::Value> {
    let rows = AVATAR_ROWS.map(|row| Row {
        id: row.id,
        avatars: row
            .avatars
            .iter()
            .map(|id| Avatar {
                id,
                url: avatar_url(id),
            })
            .collect(),
    });
    Json(serde_json::json!({ "rows": rows }))
}

/// `GET /api/avatars/:name?w=` → `ID.webp`, the still picture, or `ID.avif`, the
/// same Kromie moving. `?w=` is the width it is drawn at.
async fn picture(
    Path(name): Path<String>,
    Query(asked): Query<ImageQuery>,
    headers: HeaderMap,
) -> Response {
    let Some(picture) = kroma_avatars::picture(&name, asked.w) else {
        return json_error(StatusCode::NOT_FOUND, "avatar not found");
    };
    let kept = [
        (header::ETAG, HeaderValue::from_static(TAG)),
        (header::CACHE_CONTROL, A_WEEK),
    ];
    if headers.get(header::IF_NONE_MATCH).is_some_and(|held| held == TAG) {
        return (StatusCode::NOT_MODIFIED, kept).into_response();
    }
    let kind = [(header::CONTENT_TYPE, picture.content_type)];
    (kept, kind, picture.bytes).into_response()
}
