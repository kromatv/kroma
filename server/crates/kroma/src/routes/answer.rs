use axum::Json;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde::Serialize;
use serde_json::Value;

use crate::Error;
use crate::routes::{Types, Wire};

/// What an attribute route returns: a [`Wire`] value its client reads as
/// JSON, `()` for `204 No Content`, or a [`Result`](crate::Result) of either.
#[diagnostic::on_unimplemented(
    message = "an attribute route cannot answer `{Self}`",
    note = "return a `#[kroma::dto]` type, `()`, or a `kroma::Result` of one; a route answering anything else is a plain axum route"
)]
pub trait Answer {
    /// The schema of the body this answers, `None` when it has none.
    fn describe(types: &mut Types) -> Option<Value>;

    fn answer(self) -> Response;
}

impl<T: Serialize + Wire> Answer for T {
    fn describe(types: &mut Types) -> Option<Value> {
        Some(T::schema(types))
    }

    fn answer(self) -> Response {
        Json(self).into_response()
    }
}

impl<T: Serialize + Wire> Answer for Json<T> {
    fn describe(types: &mut Types) -> Option<Value> {
        Some(T::schema(types))
    }

    fn answer(self) -> Response {
        self.into_response()
    }
}

impl Answer for () {
    fn describe(_: &mut Types) -> Option<Value> {
        None
    }

    fn answer(self) -> Response {
        StatusCode::NO_CONTENT.into_response()
    }
}

impl<T: Answer> Answer for Result<T, Error> {
    fn describe(types: &mut Types) -> Option<Value> {
        T::describe(types)
    }

    fn answer(self) -> Response {
        match self {
            Ok(answered) => answered.answer(),
            Err(failed) => failed.into_response(),
        }
    }
}
