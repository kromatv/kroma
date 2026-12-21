use axum::http::StatusCode;
use axum::response::Response;
use axum::Json;

use super::caller::{AtRoom, Caller};
use crate::api::error::json_error;
use crate::model::together::{Call, IceServers, Room, SignalSend, Speaking};
use crate::services::together::{Answer, Together};

/// `PUT /api/together/rooms/:roomId/call` sets the caller's part in the
/// room's call, and answers the room after it. Turning both the microphone
/// and the camera off ends the part.
pub async fn part(
    caller: Caller,
    AtRoom(room): AtRoom,
    Json(part): Json<Call>,
) -> Result<Json<Room>, Response> {
    let after = talking(&caller, move |rooms, user| rooms.call(&room, user, &part)).await?;
    caller.shown(after).await.map(Json)
}

/// `POST /api/together/rooms/:roomId/call/signals` passes one setup message
/// on to the device it names, which must be in the room.
pub async fn signal(
    caller: Caller,
    AtRoom(room): AtRoom,
    Json(send): Json<SignalSend>,
) -> Result<StatusCode, Response> {
    talking(&caller, move |rooms, user| rooms.signal(&room, user, send)).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `POST /api/together/rooms/:roomId/call/speaking` tells the others in the
/// room whether the caller is heard right now.
pub async fn speaking(
    caller: Caller,
    AtRoom(room): AtRoom,
    Json(heard): Json<Speaking>,
) -> Result<StatusCode, Response> {
    talking(&caller, move |rooms, user| {
        rooms.speaking(&room, user, heard)
    })
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `GET /api/together/rooms/:roomId/call/ice-servers`: where the caller's
/// device finds its own address for the room's call.
pub async fn ice_servers(
    caller: Caller,
    AtRoom(room): AtRoom,
) -> Result<Json<IceServers>, Response> {
    talking(&caller, move |rooms, user| rooms.ice_servers(&room, user))
        .await
        .map(Json)
}

async fn talking<T, F>(caller: &Caller, call: F) -> Result<T, Response>
where
    T: Send + 'static,
    F: FnOnce(&Together, &str) -> Answer<T> + Send + 'static,
{
    if caller.watcher().await?.kids {
        return Err(json_error(
            StatusCode::FORBIDDEN,
            "a Kids session neither talks nor listens in a room",
        ));
    }
    let user = caller.id();
    caller.asked(move |rooms| call(rooms, &user)).await
}
