use std::sync::{Arc, Mutex};

use axum::extract::State;
use axum::http::{HeaderMap, StatusCode, Uri};
use axum::response::{IntoResponse, Response};
use axum::{Json, Router};
use kroma_engine::point::StubFn;
use serde_json::Value;

use super::{TestApp, installed_module};

/// One call a [`module_answering`] received: its path, without the `/_port/` a
/// point's methods are under, the bearer it carried, and its JSON body.
#[derive(Debug, Clone, PartialEq)]
pub struct Heard {
    pub path: String,
    pub bearer: String,
    pub body: Value,
}

pub type HeardCalls = Arc<Mutex<Vec<Heard>>>;

/// Installs `id` as a running module that answers `point`: `answer` is asked
/// with the path of each call and its body, and `None` is a 500.
pub fn module_answering(t: &TestApp, (id, point): (&str, &str), answer: StubFn) -> HeardCalls {
    installed_module(
        t,
        id,
        &format!(r#", "contributes": [{{ "point": "{point}" }}]"#),
    );
    let heard = HeardCalls::default();
    let module = Router::new()
        .fallback(answered)
        .with_state((answer, heard.clone()));
    t.supervisor.stand_in(id, module);
    heard
}

async fn answered(
    State((answer, heard)): State<(StubFn, HeardCalls)>,
    uri: Uri,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Response {
    let path = uri.path().trim_start_matches("/_port/").to_string();
    let bearer = headers["authorization"].to_str().unwrap().to_string();
    let said = answer(&path, &body);
    heard.lock().unwrap().push(Heard { path, bearer, body });
    match said {
        Some(value) => Json(value).into_response(),
        None => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}
