use anyhow::{anyhow, bail, Result};
use serde::Deserialize;
use serde_json::{json, Map, Value};

use crate::profiles::Client;
use crate::web::Web;

const API: &str = "https://www.youtube.com/youtubei/v1";
const ORIGIN: &str = "https://www.youtube.com";

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct Player {
    pub(crate) playability_status: Playability,
    pub(crate) streaming_data: StreamingData,
    pub(crate) video_details: VideoDetails,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct Playability {
    pub(crate) status: String,
    pub(crate) reason: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct StreamingData {
    pub(crate) adaptive_formats: Vec<Format>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct VideoDetails {
    pub(crate) length_seconds: String,
    pub(crate) is_live_content: bool,
}

#[derive(Debug, Default, Clone, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct Format {
    pub(crate) itag: u32,
    pub(crate) mime_type: String,
    pub(crate) url: Option<String>,
    pub(crate) content_length: Option<String>,
    pub(crate) height: Option<u32>,
    pub(crate) bitrate: u64,
    pub(crate) audio_track: Option<AudioTrack>,
    pub(crate) is_drc: bool,
}

#[derive(Debug, Default, Clone, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct AudioTrack {
    pub(crate) id: String,
    pub(crate) display_name: String,
    pub(crate) audio_is_default: bool,
    pub(crate) is_auto_dubbed: bool,
}

impl Format {
    pub(crate) fn size(&self) -> Option<u64> {
        self.content_length.as_deref()?.parse().ok()
    }
}

impl Player {
    pub(crate) fn length_seconds(&self) -> u64 {
        self.video_details.length_seconds.parse().unwrap_or(0)
    }
}

#[derive(Debug)]
pub(crate) enum Refused {
    NeedsVisitor,
    Other(String),
}

impl std::fmt::Display for Refused {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Refused::NeedsVisitor => write!(f, "YouTube asked this client to sign in"),
            Refused::Other(reason) => write!(f, "{reason}"),
        }
    }
}

impl std::error::Error for Refused {}

pub(crate) struct InnerTube<'a> {
    pub(crate) web: &'a dyn Web,
    pub(crate) client: &'a Client,
}

impl InnerTube<'_> {
    pub(crate) fn visitor_id(&self) -> Result<String> {
        let body = json!({ "context": self.context() });
        self.post("visitor_id", None, &body)?
            .pointer("/responseContext/visitorData")
            .and_then(Value::as_str)
            .filter(|v| !v.is_empty())
            .map(str::to_string)
            .ok_or_else(|| anyhow!("YouTube handed out no visitor id"))
    }

    pub(crate) fn player(&self, visitor: &str, video: &str) -> Result<Player> {
        let body = json!({
            "context": self.context(),
            "videoId": video,
            "playbackContext": { "contentPlaybackContext": { "html5Preference": "HTML5_PREF_WANTS" } },
            "contentCheckOk": true,
            "racyCheckOk": true,
        });
        let player: Player = serde_json::from_value(self.post("player", Some(visitor), &body)?)?;
        let Playability { status, reason } = &player.playability_status;
        match status.as_str() {
            "OK" => Ok(player),
            "LOGIN_REQUIRED" => Err(Refused::NeedsVisitor.into()),
            _ => {
                let reason = reason.as_deref().unwrap_or_default();
                bail!(Refused::Other(
                    format!("{status} {reason}").trim().to_string()
                ))
            }
        }
    }

    fn post(&self, endpoint: &str, visitor: Option<&str>, body: &Value) -> Result<Value> {
        let url = format!("{API}/{endpoint}?prettyPrint=false");
        self.web.post_json(&url, &self.headers(visitor), body)
    }

    fn context(&self) -> Value {
        let client = self.client;
        let mut fields = Map::new();
        fields.insert("clientName".into(), json!(client.client_name));
        fields.insert("clientVersion".into(), json!(client.client_version));
        fields.insert("userAgent".into(), json!(client.user_agent));
        fields.insert("hl".into(), json!("en"));
        for (key, value) in &client.context {
            fields.insert(key.clone(), json!(value));
        }
        json!({ "client": Value::Object(fields) })
    }

    fn headers(&self, visitor: Option<&str>) -> Vec<(&'static str, String)> {
        let client = self.client;
        let mut out = vec![
            ("User-Agent", client.user_agent.clone()),
            ("X-YouTube-Client-Name", client.client_name_id.to_string()),
            ("X-YouTube-Client-Version", client.client_version.clone()),
            ("Origin", ORIGIN.to_string()),
        ];
        out.extend(visitor.map(|visitor| ("X-Goog-Visitor-Id", visitor.to_string())));
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    use crate::test_support::{client, Recorded};

    fn ask_player(web: &Recorded) -> Result<Player> {
        let client = client("visionos");
        InnerTube {
            web,
            client: &client,
        }
        .player("visitor", "abcdefghijk")
    }

    fn ask_visitor(web: &Recorded) -> Result<String> {
        let client = client("visionos");
        InnerTube {
            web,
            client: &client,
        }
        .visitor_id()
    }

    #[test]
    fn the_player_call_names_the_client_the_way_youtube_reads_it() {
        let web = Recorded::answering(vec![json!({ "playabilityStatus": { "status": "OK" } })]);

        ask_player(&web).unwrap();

        let (url, headers, body) = web.sent(0);
        assert_eq!(
            url,
            "https://www.youtube.com/youtubei/v1/player?prettyPrint=false"
        );
        assert!(headers.contains(&("X-Goog-Visitor-Id".to_string(), "visitor".to_string())));
        assert_eq!(body["context"]["client"]["clientName"], "VISIONOS");
        assert_eq!(body["context"]["client"]["deviceMake"], "Apple");
        assert_eq!(body["videoId"], "abcdefghijk");
        assert_eq!(
            (&body["contentCheckOk"], &body["racyCheckOk"]),
            (&json!(true), &json!(true))
        );
    }

    #[test]
    fn a_sign_in_wall_asks_for_a_fresh_visitor() {
        let web = Recorded::answering(vec![
            json!({ "playabilityStatus": { "status": "LOGIN_REQUIRED" } }),
        ]);

        let refused = ask_player(&web).unwrap_err();

        assert!(matches!(
            refused.downcast_ref::<Refused>(),
            Some(Refused::NeedsVisitor)
        ));
    }

    #[test]
    fn the_visitor_id_is_read_from_the_response_context() {
        let web = Recorded::answering(vec![json!({ "responseContext": { "visitorData": "Cgt" } })]);

        let visitor = ask_visitor(&web).unwrap();

        assert_eq!(visitor, "Cgt");
    }

    #[test]
    fn an_empty_or_missing_visitor_id_is_a_failure() {
        let answers = [
            json!({ "responseContext": { "visitorData": "" } }),
            json!({}),
        ];

        let refusals =
            answers.map(|answer| ask_visitor(&Recorded::answering(vec![answer])).unwrap_err());

        assert_eq!(
            refusals.map(|refused| refused.to_string()),
            ["YouTube handed out no visitor id"; 2]
        );
    }

    #[test]
    fn a_video_that_does_not_say_how_long_it_is_lasts_no_time() {
        let lengths = ["189", "", "long"].map(|length| {
            let player: Player =
                serde_json::from_value(json!({ "videoDetails": { "lengthSeconds": length } }))
                    .unwrap();
            player.length_seconds()
        });

        assert_eq!(lengths, [189, 0, 0]);
    }

    #[test]
    fn a_refused_video_says_what_youtube_said() {
        let refused = |status: Value| {
            let web = Recorded::answering(vec![json!({ "playabilityStatus": status })]);
            ask_player(&web).unwrap_err().to_string()
        };

        let reasons = [
            refused(json!({ "status": "UNPLAYABLE", "reason": "Video unavailable" })),
            refused(json!({ "status": "ERROR" })),
            refused(json!({ "status": "LOGIN_REQUIRED" })),
        ];

        assert_eq!(
            reasons,
            [
                "UNPLAYABLE Video unavailable",
                "ERROR",
                "YouTube asked this client to sign in"
            ]
        );
    }
}
