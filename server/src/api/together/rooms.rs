use axum::extract::Query;
use axum::http::StatusCode;
use axum::response::Response;
use axum::Json;
use serde::Deserialize;

use super::caller::{AtRoom, Caller};
use crate::api::error::json_error;
use crate::api::util::blocking;
use crate::api::visibility::{self, Title};
use crate::model::together::{Opening, Refused, Room, RoomStart, Watcher};
use crate::services::together;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PeopleQuery {
    item_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InviteBody {
    user_ids: Vec<String>,
}

/// `GET /api/together/people?itemId=` every other account that may see the
/// title (PLAY-89), sorted by name.
pub async fn people(
    caller: Caller,
    Query(query): Query<PeopleQuery>,
) -> Result<Json<Vec<Watcher>>, Response> {
    visibility::gate(&caller.state, &caller.viewer, Title::Item(&query.item_id)).await?;
    let (state, me) = (caller.state.clone(), caller.id());
    let found = blocking(move || together::who_may_watch(&state, &query.item_id, &me)).await?;
    Ok(Json(found))
}

/// `POST /api/together/rooms` opens a room on a title the caller may see.
/// An invitee who may not see it is left out without a word, and a start of
/// more than 8 people is refused (PLAY-91).
pub async fn start(caller: Caller, Json(body): Json<RoomStart>) -> Result<Json<Room>, Response> {
    visibility::gate(&caller.state, &caller.viewer, Title::Item(&body.item_id)).await?;
    let invite = caller.invitable(&body.item_id, &body.invite).await?;
    let by = caller.watcher().await?;
    let started = caller
        .answered(move |rooms| {
            let opening = Opening {
                by: &by,
                item_id: &body.item_id,
                position_ms: body.position_ms.unwrap_or_default(),
                invite: &invite,
            };
            rooms.start(&opening)
        })
        .await?
        .map_err(unopened)?;
    caller.shown(started).await.map(Json)
}

/// `GET /api/together/rooms` the rooms the caller is in or invited to, on
/// titles the caller may see.
pub async fn rooms(caller: Caller) -> Result<Json<Vec<Room>>, Response> {
    let user = caller.id();
    let found = caller.asked(move |rooms| rooms.rooms(&user).map(Ok)).await?;
    caller.in_sight(found).await.map(Json)
}

/// `GET /api/together/rooms/:roomId`
pub async fn room(caller: Caller, AtRoom(room): AtRoom) -> Result<Json<Room>, Response> {
    caller.room(room).await.map(Json)
}

/// `POST /api/together/rooms/:roomId/join` puts the caller where the others
/// are, in a room they are invited to on a title they may see.
pub async fn join(caller: Caller, AtRoom(room): AtRoom) -> Result<Json<Room>, Response> {
    let found = caller.room(room).await?;
    let by = caller.watcher().await?;
    let joined = caller
        .asked(move |rooms| rooms.join(&found.id, &by))
        .await?;
    caller.shown(joined).await.map(Json)
}

/// `POST /api/together/rooms/:roomId/invite` invites those of `userIds` who
/// may see the room's title.
pub async fn invite(
    caller: Caller,
    AtRoom(room): AtRoom,
    Json(body): Json<InviteBody>,
) -> Result<StatusCode, Response> {
    let found = caller.room(room).await?;
    let invite = caller.invitable(&found.item_id, &body.user_ids).await?;
    if !invite.is_empty() {
        let by = caller.id();
        caller
            .asked(move |rooms| rooms.invite(&found.id, &by, &invite))
            .await?;
    }
    Ok(StatusCode::NO_CONTENT)
}

fn unopened(why: Refused) -> Response {
    json_error(StatusCode::FAILED_DEPENDENCY, &why.to_string())
}
