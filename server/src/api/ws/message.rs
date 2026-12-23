use serde::Deserialize;

use crate::model::{CastPlayback, CastWakeHint};

#[derive(Debug, Deserialize)]
#[serde(tag = "type")]
pub(super) enum ClientMessage {
    #[serde(rename = "cast.hello")]
    Hello {
        #[serde(rename = "receiverId")]
        receiver_id: String,
        #[serde(default)]
        name: String,
        #[serde(default)]
        platform: String,
        #[serde(default)]
        wake: Option<CastWakeHint>,
    },
    #[serde(rename = "cast.state")]
    State {
        #[serde(default)]
        playback: Option<CastPlayback>,
    },
    #[serde(rename = "cast.ack")]
    Ack { seq: u64 },
    #[serde(rename = "cast.control")]
    Control {
        #[serde(rename = "receiverId")]
        receiver_id: String,
        #[serde(default)]
        name: String,
    },
    #[serde(rename = "cast.release")]
    Release,
    #[serde(rename = "cast.kick")]
    Kick {
        #[serde(rename = "controllerId")]
        controller_id: String,
    },
}
