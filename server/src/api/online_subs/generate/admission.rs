use axum::http::StatusCode;
use axum::response::Response;

use crate::api::accounts::wears_kids;
use crate::api::error::json_error;
use crate::api::util::query;
use crate::db;
use crate::model::{Permission, User};
use crate::services::subtitles::GenMode;
use crate::state::SharedState;

use crate::api::online_subs::{transcriber_available, translator_available};

const MAX_LABEL_CHARS: usize = 40;

pub(super) async fn refuse_kids(state: &SharedState, user: &User) -> Result<(), Response> {
    if wears_kids(state, user).await? {
        return Err(json_error(
            StatusCode::FORBIDDEN,
            "a Kids session cannot do this",
        ));
    }
    Ok(())
}

// Cheap, synchronous config gates (no I/O) so the client gets a real error
// instead of a genId that fails the instant it starts.
pub(super) fn refuse_unavailable(state: &SharedState, mode: GenMode) -> Result<(), Response> {
    let reason = match mode {
        GenMode::Transcribe if !transcriber_available(state) => {
            "the Whisper module is not installed or not running"
        }
        GenMode::Translate if !translator_available(state) => {
            "no LLM provider configured for translation (admin IA page)"
        }
        _ => return Ok(()),
    };
    Err(json_error(StatusCode::BAD_REQUEST, reason))
}

pub(super) fn track_label(raw: &str) -> Result<String, Response> {
    let label = raw.trim();
    let fits = !label.is_empty() && label.chars().count() <= MAX_LABEL_CHARS;
    if fits && !label.chars().any(char::is_control) {
        return Ok(label.to_string());
    }
    Err(json_error(StatusCode::BAD_REQUEST, "invalid language"))
}

pub(super) fn spoken_label(raw: Option<&str>) -> Result<(), Response> {
    match raw.map(str::trim).filter(|spoken| !spoken.is_empty()) {
        Some(spoken) => track_label(spoken).map(drop),
        None => Ok(()),
    }
}

pub(super) async fn refuse_replacing(
    state: &SharedState,
    user: &User,
    (item_id, track_id): (&str, String),
) -> Result<(), Response> {
    if user.can(Permission::LibraryManage) {
        return Ok(());
    }
    let item_id = item_id.to_string();
    let exists = query(&state.db, move |pool| {
        let conn = pool.get()?;
        Ok(db::downloaded_sub(&conn, &item_id, &track_id)?.is_some())
    })
    .await?;
    if exists {
        return Err(json_error(
            StatusCode::CONFLICT,
            "this track already exists",
        ));
    }
    Ok(())
}

pub(super) fn busy() -> Response {
    json_error(
        StatusCode::TOO_MANY_REQUESTS,
        "a subtitle generation is already running",
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_track_is_named_in_at_most_forty_letters_on_one_line() {
        assert_eq!(track_label(&"é".repeat(40)).unwrap(), "é".repeat(40));
        for refused in ["é".repeat(41), " ".to_string(), "a\nb".to_string()] {
            assert!(track_label(&refused).is_err(), "{refused:?}");
        }
    }
}
