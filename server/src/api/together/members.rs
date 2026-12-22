use axum::http::StatusCode;
use axum::response::Response;
use axum::Json;
use serde::Deserialize;

use super::caller::{AtRoom, Caller};
use crate::api::error::json_error;
use crate::model::together::{
    self, Leaving, MemberReport, Reaction, Room, RoomCommand, RoomWatch, Sitting,
};
use crate::services::together::{Answer, Together};

#[derive(Debug, Deserialize)]
pub struct ReactionBody {
    reaction: Reaction,
}

#[derive(Debug, Deserialize)]
pub struct MessageBody {
    text: String,
}

/// `PUT /api/together/rooms/:roomId/seat`: the caller watches on the device
/// the body names from now on (PLAY-165). Answers the room after it.
pub async fn sit(
    caller: Caller,
    AtRoom(room): AtRoom,
    Json(sitting): Json<Sitting>,
) -> Result<Json<Room>, Response> {
    let user = caller.id();
    let after = caller
        .asked(move |rooms| rooms.sit(&room, &user, &sitting.seat))
        .await?;
    caller.shown(after).await.map(Json)
}

/// `POST /api/together/rooms/:roomId/leave` stops only the caller. A body
/// naming the device that closed stops nothing when they watch on another.
pub async fn leave(
    caller: Caller,
    AtRoom(room): AtRoom,
    leaving: Option<Json<Option<Leaving>>>,
) -> Result<StatusCode, Response> {
    let seat = leaving.and_then(|Json(leaving)| leaving?.seat);
    settled(caller, move |rooms, user| {
        rooms.leave(&room, user, seat.as_ref())
    })
    .await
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

/// `POST /api/together/rooms/:roomId/watch` moves the room on to a title the
/// caller may see, and answers the room after it. Whoever may not see that
/// title leaves the room in the same change (PLAY-127).
pub async fn watch(
    caller: Caller,
    AtRoom(room): AtRoom,
    Json(watch): Json<RoomWatch>,
) -> Result<Json<Room>, Response> {
    caller.may_see(&watch.item_id).await?;
    let user = caller.id();
    let after = caller
        .asked(move |rooms| rooms.watch(&room, &user, &watch))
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
    let by = caller.watcher().await?;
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
    let by = caller.watcher().await?;
    if by.kids {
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
    settled(caller, move |rooms, _| rooms.message(&room, &by, &text)).await
}

async fn settled<F>(caller: Caller, call: F) -> Result<StatusCode, Response>
where
    F: FnOnce(&Together, &str) -> Answer<()> + Send + 'static,
{
    let user = caller.id();
    caller.asked(move |rooms| call(rooms, &user)).await?;
    Ok(StatusCode::NO_CONTENT)
}
