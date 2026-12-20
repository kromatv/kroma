use axum::http::StatusCode;
use axum::response::Response;
use axum::Json;
use serde::Deserialize;

use super::caller::{AtRoom, Caller};
use crate::api::accounts;
use crate::api::error::json_error;
use crate::model::together::{self, MemberReport, Reaction, Room, RoomCommand};
use crate::services::together::{Together, Unanswered};

#[derive(Debug, Deserialize)]
pub struct ReactionBody {
    reaction: Reaction,
}

#[derive(Debug, Deserialize)]
pub struct MessageBody {
    text: String,
}

/// `POST /api/together/rooms/:roomId/leave` stops only the caller.
pub async fn leave(caller: Caller, AtRoom(room): AtRoom) -> Result<StatusCode, Response> {
    settled(caller, move |rooms, user| rooms.leave(&room, user)).await
}

/// `POST /api/together/rooms/:roomId/decline`: *Not now*. The invitation
/// goes, and the room stays among the caller's rooms while it lasts.
pub async fn decline(caller: Caller, AtRoom(room): AtRoom) -> Result<StatusCode, Response> {
    settled(caller, move |rooms, user| rooms.decline(&room, user)).await
}

/// `POST /api/together/rooms/:roomId/commands` answers the room after the
/// command.
pub async fn command(
    caller: Caller,
    AtRoom(room): AtRoom,
    Json(command): Json<RoomCommand>,
) -> Result<Json<Room>, Response> {
    let user = caller.id();
    let after = caller
        .asked(move |rooms| rooms.command(&room, &user, &command))
        .await?;
    caller.shown(after).await.map(Json)
}

/// `POST /api/together/rooms/:roomId/report`: the caller's player's beat.
pub async fn report(
    caller: Caller,
    AtRoom(room): AtRoom,
    Json(report): Json<MemberReport>,
) -> Result<StatusCode, Response> {
    settled(caller, move |rooms, user| {
        rooms.report(&room, user, &report)
    })
    .await
}

/// `POST /api/together/rooms/:roomId/reactions`, open to a Kids session.
pub async fn react(
    caller: Caller,
    AtRoom(room): AtRoom,
    Json(body): Json<ReactionBody>,
) -> Result<StatusCode, Response> {
    let by = caller.watcher();
    settled(caller, move |rooms, _| {
        rooms.react(&room, &by, body.reaction)
    })
    .await
}

/// `POST /api/together/rooms/:roomId/messages`, refused to a Kids session
/// (PLAY-135). The text is trimmed, and is 1 to 200 characters.
pub async fn message(
    caller: Caller,
    AtRoom(room): AtRoom,
    Json(body): Json<MessageBody>,
) -> Result<StatusCode, Response> {
    if accounts::wears_kids(&caller.state, &caller.viewer.user).await? {
        return Err(json_error(
            StatusCode::FORBIDDEN,
            "a Kids session sends no message",
        ));
    }
    let Some(text) = together::message_text(&body.text).map(str::to_string) else {
        return Err(json_error(
            StatusCode::BAD_REQUEST,
            "a message is 1 to 200 characters",
        ));
    };
    let by = caller.watcher();
    settled(caller, move |rooms, _| rooms.message(&room, &by, &text)).await
}

async fn settled<F>(caller: Caller, call: F) -> Result<StatusCode, Response>
where
    F: FnOnce(&Together, &str) -> Result<(), Unanswered> + Send + 'static,
{
    let user = caller.id();
    caller.asked(move |rooms| call(rooms, &user)).await?;
    Ok(StatusCode::NO_CONTENT)
}
