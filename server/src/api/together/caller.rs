use std::sync::Arc;

use axum::extract::{FromRequestParts, Path};
use axum::http::request::Parts;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};

use crate::api::error::{json_error, lerr_for};
use crate::api::extract::profile_of;
use crate::api::util::blocking;
use crate::api::visibility::{self, AuthViewer, Viewer};
use crate::model::together::{Room, RoomId, Watcher};
use crate::model::User;
use crate::services::together::{self, Together, Unanswered};
use crate::state::SharedState;

/// The session's account and the module answering `together`. Rejects with
/// the API's 404 when no module answers.
pub(super) struct Caller {
    pub(super) state: SharedState,
    pub(super) viewer: Viewer,
    rooms: Arc<Together>,
}

impl FromRequestParts<SharedState> for Caller {
    type Rejection = Response;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &SharedState,
    ) -> Result<Self, Self::Rejection> {
        let AuthViewer(viewer) = AuthViewer::from_request_parts(parts, state).await?;
        let rooms = kroma_module_host::service::<Together>(state.as_ref())
            .filter(|rooms| rooms.live())
            .ok_or_else(|| module_absent(&viewer.user))?;
        Ok(Self {
            state: state.clone(),
            viewer,
            rooms,
        })
    }
}

/// The room a path names. Rejects with a 400 what is not a room id.
pub(super) struct AtRoom(pub(super) RoomId);

impl<S: Send + Sync> FromRequestParts<S> for AtRoom {
    type Rejection = Response;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        let Path(id) = Path::<String>::from_request_parts(parts, state)
            .await
            .map_err(IntoResponse::into_response)?;
        RoomId::try_from(id)
            .map(Self)
            .map_err(|why| json_error(StatusCode::BAD_REQUEST, why))
    }
}

impl Caller {
    pub(super) fn id(&self) -> String {
        self.viewer.user.id.clone()
    }

    pub(super) async fn watcher(&self) -> Result<Watcher, Response> {
        let profile = profile_of(&self.state, self.id()).await?;
        Ok(together::watcher(&self.viewer.user, &profile))
    }

    /// `call` on the module, off the runtime, with its silence answered as
    /// the API answers it.
    pub(super) async fn asked<T, F>(&self, call: F) -> Result<T, Response>
    where
        T: Send + 'static,
        F: FnOnce(&Together) -> Result<T, Unanswered> + Send + 'static,
    {
        let rooms = Arc::clone(&self.rooms);
        let answer = blocking(move || Ok(call(&rooms))).await?;
        answer.map_err(|why| unanswered(&self.viewer.user, why))
    }

    /// The room as the module answers it for the caller, when the caller may
    /// see its title too.
    pub(super) async fn room(&self, room: RoomId) -> Result<Room, Response> {
        let user = self.id();
        let found = self.asked(move |rooms| rooms.room(&room, &user)).await?;
        self.shown(found).await
    }

    /// `room`, unless the caller may not see its title.
    pub(super) async fn shown(&self, room: Room) -> Result<Room, Response> {
        self.in_sight(vec![room])
            .await?
            .pop()
            .ok_or_else(room_not_found)
    }

    /// `rooms` but those whose title the caller may not see.
    pub(super) async fn in_sight(&self, rooms: Vec<Room>) -> Result<Vec<Room>, Response> {
        let items = rooms.iter().map(|room| room.item_id.clone()).collect();
        let seen = visibility::visible_item_ids(&self.state, &self.viewer, items).await?;
        Ok(rooms
            .into_iter()
            .filter(|room| seen.contains(&room.item_id))
            .collect())
    }

    /// Those of `user_ids` the caller may invite to watch `item_id`.
    pub(super) async fn invitable(
        &self,
        item_id: &str,
        user_ids: &[String],
    ) -> Result<Vec<Watcher>, Response> {
        let (state, by) = (self.state.clone(), self.id());
        let (item_id, user_ids) = (item_id.to_string(), user_ids.to_vec());
        blocking(move || together::invitable(&state, (&item_id, &by), &user_ids)).await
    }
}

fn module_absent(user: &User) -> Response {
    lerr_for(user, StatusCode::NOT_FOUND, "error.moduleDisabled")
}

fn room_not_found() -> Response {
    json_error(StatusCode::NOT_FOUND, "room not found")
}

fn unanswered(user: &User, why: Unanswered) -> Response {
    match why {
        Unanswered::Absent => module_absent(user),
        Unanswered::Refused(reason) => {
            tracing::debug!(%reason, "the together module refused");
            room_not_found()
        }
        Unanswered::Failed(detail) => {
            tracing::warn!(%detail, "the together module could not answer");
            json_error(
                StatusCode::FAILED_DEPENDENCY,
                "the module watching together could not answer",
            )
        }
    }
}
