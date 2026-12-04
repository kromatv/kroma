//! A viewing as the core tells it on the `viewing.*` topics.

use kroma::prelude::*;

use crate::{devices, relay, rules};

pub const TOPICS: [&str; 6] = [
    "viewing.started",
    "viewing.paused",
    "viewing.resumed",
    "viewing.credits",
    "viewing.ended",
    "viewing.stopped",
];

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Viewing {
    #[serde(rename = "type")]
    pub topic: String,
    pub device: Device,
    pub item_id: String,
    pub kind: String,
    pub home: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Device {
    pub id: Option<String>,
    pub name: String,
}

impl Viewing {
    pub fn event(&self) -> &str {
        self.topic.trim_start_matches("viewing.")
    }
}

pub async fn heard(ctx: Ctx, viewing: Viewing) -> Result {
    let room = devices::remember(&ctx, &viewing.device).await?;
    if let Some(room) = &room {
        rules::play(&ctx, room, viewing.event()).await?;
    }
    let to = relay::Destinations::read().await;
    let title = relay::title(&ctx, &to, &viewing.item_id).await;
    relay::post(&to, &relay::Message::of(&viewing, room, title)).await;
    Ok(())
}
