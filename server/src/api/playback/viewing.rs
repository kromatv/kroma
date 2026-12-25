//! The heartbeat's side of what modules hear of a viewing: who is watching
//! what, on which device, and whether that device is in the server's house.

use axum::http::HeaderMap;

use super::heartbeat::PingBody;
use super::progress::item_marks;
use crate::api::extract::bearer_from_headers;
use crate::api::util::query;
use crate::db;
use crate::model::MediaItem;
use crate::services::playback::{Device, Ending, Playhead, Viewing};
use crate::services::settings;
use crate::state::SharedState;

/// A viewing seen for the first time, before the server has placed its device.
pub struct Opening {
    viewing: Viewing,
    ip: String,
}

/// Who a viewing is for: the account watching and the address its player
/// beats from.
pub struct Watcher<'a> {
    user_id: &'a str,
    ip: &'a str,
}

impl<'a> Watcher<'a> {
    /// `user_id`'s player, beating from `ip`.
    pub fn new(user_id: &'a str, ip: &'a str) -> Self {
        Self { user_id, ip }
    }
}

/// What a first beat of `watcher`'s player tells of its viewing.
pub fn opening(body: &PingBody, item: &MediaItem, watcher: &Watcher<'_>) -> Opening {
    let viewing = Viewing {
        session_id: body.session_id.clone(),
        user_id: watcher.user_id.to_string(),
        device: Device {
            id: None,
            name: body.device.clone().unwrap_or_else(|| "Appareil".into()),
        },
        item_id: item.id.clone(),
        kind: item.kind.clone(),
        position_ms: body.position_ms,
        duration_ms: body.duration_ms,
        home: false,
    };
    Opening {
        viewing,
        ip: watcher.ip.to_string(),
    }
}

/// Where one beat puts the player.
pub fn playhead(body: &PingBody) -> Playhead {
    Playhead {
        position_ms: body.position_ms,
        duration_ms: body.duration_ms,
        paused: body.state == "paused",
    }
}

/// Place a new viewing's device, read where its title ends, and follow it.
pub async fn follow(state: &SharedState, headers: &HeaderMap, opening: Option<Opening>) {
    let Some(Opening { mut viewing, ip }) = opening else {
        return;
    };
    let bearer = bearer_from_headers(headers).unwrap_or_default();
    let device = query(&state.db, move |pool| db::session_device_id(&pool, &bearer)).await;
    viewing.device.id = device.ok().flatten();
    viewing.home = state.direct.household(&state.settings).holds(&ip);
    let ending = Ending {
        marks: item_marks(state, &viewing.item_id)
            .await
            .unwrap_or_default(),
        played_percent: settings::played_percent(&state.settings),
    };
    state.viewings.open(viewing, ending);
    let later = state.clone();
    tokio::spawn(async move {
        later.direct.learn_public_address(&later.settings).await;
    });
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn a_player_is_paused_only_when_it_says_so() {
        let paused = |state: &str| {
            let body =
                json!({ "sessionId": "s1", "itemId": "m1", "positionMs": 0, "state": state });
            playhead(&serde_json::from_value(body).unwrap()).paused
        };

        assert_eq!((paused("paused"), paused("playing")), (true, false));
    }
}
