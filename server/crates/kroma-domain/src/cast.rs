//! Cast: the wire vocabulary for driving playback on another device. A TV app
//! is a **receiver**; a phone or browser is a **sender** acting as its remote.
//! Pure data, no I/O - the live roster lives in `kroma-engine`'s `services::cast`.

use serde::{Deserialize, Deserializer, Serialize};

use crate::media::MediaItem;

/// `Buffering` is "playing, but stalled" - senders keep the pause button.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum CastState {
    Idle,
    Playing,
    Paused,
    Buffering,
    // Anything a newer client invents, so an older server never rejects a
    // heartbeat it merely doesn't recognize.
    #[serde(other)]
    Unknown,
}

/// A track as *the receiver's* player numbers them: its subtitle list also holds
/// AI-generated tracks the catalog item never had.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CastTrack {
    pub index: i64,
    pub label: String,
}

/// What a receiver reports about its own playback on each heartbeat.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CastPlayback {
    pub item_id: String,
    pub position_ms: i64,
    pub duration_ms: Option<i64>,
    /// How far ahead the receiver's player holds, from the start of the title.
    pub buffered_ms: Option<i64>,
    pub state: CastState,
    #[serde(default)]
    pub audio_tracks: Vec<CastTrack>,
    pub audio_index: Option<i64>,
    // A `None` subtitle_index means subtitles off.
    #[serde(default)]
    pub subtitles: Vec<CastTrack>,
    pub subtitle_index: Option<i64>,
    /// The room it plays in, when people watch together.
    pub room_id: Option<String>,
    /// Whether it plays the voices of that room itself.
    pub voices: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CastNowPlaying {
    pub item: MediaItem,
    pub position_ms: i64,
    pub duration_ms: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub buffered_ms: Option<i64>,
    pub state: CastState,
    pub audio_tracks: Vec<CastTrack>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub audio_index: Option<i64>,
    pub subtitles: Vec<CastTrack>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub subtitle_index: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub room_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub voices: Option<bool>,
}

/// A sender currently driving a receiver. Presence is that sender's socket, so
/// a device that walks out of the room leaves the list on its own.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct CastController {
    // Server-minted and socket-scoped, never client-supplied, so one sender
    // cannot impersonate another in the list a television shows.
    pub id: String,
    pub name: String,
    pub username: String,
    #[serde(rename = "avatarUrl", skip_serializing_if = "Option::is_none")]
    pub avatar_url: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CastReceiver {
    pub id: String,
    pub name: String,
    pub platform: String,
    // Deliberately the only identity here: the roster is scoped to the account
    // the receiver is signed into, so a reader needs no account id or "mine"
    // flag: everything it is shown is its own.
    pub username: String,
    pub network: String,
    #[serde(rename = "nowPlaying", skip_serializing_if = "Option::is_none")]
    pub now_playing: Option<CastNowPlaying>,
    pub controllers: Vec<CastController>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub asleep: bool,
}

/// An order from a sender to a receiver. `SkipNext` carries no target on
/// purpose: resolving it here would race the TV's own idea of "current".
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum CastCommand {
    Play {
        #[serde(rename = "itemId")]
        item_id: String,
        #[serde(rename = "positionMs", default, deserialize_with = "whole_ms")]
        position_ms: i64,
        // The room to play it in: a receiver from before rooms plays it alone.
        #[serde(rename = "roomId", default, skip_serializing_if = "Option::is_none")]
        room_id: Option<String>,
    },
    Pause,
    Resume,
    TogglePlay,
    Seek {
        #[serde(rename = "positionMs", deserialize_with = "whole_ms")]
        position_ms: i64,
    },
    // Relative jump in milliseconds; negative goes back.
    Skip {
        #[serde(rename = "deltaMs", deserialize_with = "whole_ms")]
        delta_ms: i64,
    },
    SkipNext,
    Stop,
    SetAudio {
        index: usize,
    },
    // `null` turns subtitles off.
    SetSubtitle {
        index: Option<usize>,
    },
}

// A phone makes milliseconds out of seconds, and 1001 comes out as 1000.9999999999999.
fn whole_ms<'de, D: Deserializer<'de>>(deserializer: D) -> Result<i64, D::Error> {
    Ok(f64::deserialize(deserializer)?.round() as i64)
}

/// Sequenced so a receiver that gets a command twice (WS push *and* the
/// heartbeat response) applies it once, and acks it by number.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CastCommandEnvelope {
    pub seq: u64,
    pub command: CastCommand,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_place_or_a_step_between_two_milliseconds_is_the_nearest_whole_one() {
        let read = |sent: &str| serde_json::from_str::<CastCommand>(sent).unwrap();

        assert_eq!(
            read(r#"{"type":"play","itemId":"it1","positionMs":1000.9999999999999}"#),
            CastCommand::Play {
                item_id: "it1".into(),
                position_ms: 1001,
                room_id: None,
            }
        );
        assert_eq!(
            read(r#"{"type":"seek","positionMs":59999.6}"#),
            CastCommand::Seek {
                position_ms: 60_000
            }
        );
        assert_eq!(
            read(r#"{"type":"skip","deltaMs":-9999.6}"#),
            CastCommand::Skip { delta_ms: -10_000 }
        );
    }

    #[test]
    fn commands_round_trip_as_tagged_json() {
        let play = CastCommand::Play {
            item_id: "it1".into(),
            position_ms: 42,
            room_id: None,
        };
        let json = serde_json::to_string(&play).unwrap();
        assert_eq!(json, r#"{"type":"play","itemId":"it1","positionMs":42}"#);
        assert_eq!(serde_json::from_str::<CastCommand>(&json).unwrap(), play);

        assert_eq!(
            serde_json::to_string(&CastCommand::SkipNext).unwrap(),
            r#"{"type":"skipNext"}"#
        );
        assert_eq!(
            serde_json::from_str::<CastCommand>(r#"{"type":"play","itemId":"x"}"#).unwrap(),
            CastCommand::Play {
                item_id: "x".into(),
                position_ms: 0,
                room_id: None,
            }
        );
        assert_eq!(
            serde_json::to_string(&CastCommand::SetSubtitle { index: None }).unwrap(),
            r#"{"type":"setSubtitle","index":null}"#
        );
    }

    #[test]
    fn a_play_names_the_room_it_happens_in() {
        let together = r#"{"type":"play","itemId":"x","positionMs":0,"roomId":"room-0001"}"#;

        let command: CastCommand = serde_json::from_str(together).unwrap();

        assert_eq!(serde_json::to_string(&command).unwrap(), together);
    }

    #[test]
    fn an_unknown_state_does_not_fail_a_heartbeat() {
        let p: CastPlayback =
            serde_json::from_str(r#"{"itemId":"i","positionMs":1,"state":"levitating"}"#).unwrap();
        assert_eq!(p.state, CastState::Unknown);
        assert_eq!(p.duration_ms, None);
    }
}
