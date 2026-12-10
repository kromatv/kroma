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
    #[serde(default)]
    pub user_id: Option<String>,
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

/// Play the rules of the room the viewing's television is in, and tell the
/// account's home automation, all of it the account's own. A viewing that
/// names no account is nobody's, and does nothing.
pub async fn heard(ctx: Ctx, viewing: Viewing) -> Result {
    let Some(account) = viewing.user_id.clone() else {
        return Ok(());
    };
    let room = devices::remember(&ctx, &account, &viewing.device).await?;
    if let Some(room) = room.clone() {
        let owned = rules::Owned {
            account: account.clone(),
            room,
        };
        rules::play(&ctx, owned, &viewing).await?;
    }
    let Some(to) = relay::Destinations::of(&ctx, &account).await? else {
        return Ok(());
    };
    let title = relay::title(&ctx, &to, &viewing.item_id).await;
    relay::post(&to, &relay::Message::of(&viewing, room, title)).await;
    Ok(())
}
