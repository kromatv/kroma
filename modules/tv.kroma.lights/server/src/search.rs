//! The search for a Hue bridge on the server's network, for an account that
//! manages the server.

use std::time::Duration;

use kroma::host::lan::{self, LanReply};

const SEARCH_TARGET: &str = "upnp:rootdevice";
const SEARCH_WINDOW: Duration = Duration::from_secs(3);

#[kroma::dto]
pub struct Found {
    id: String,
    address: String,
}

#[kroma::post("/hue/search", requires = "settings.manage")]
pub async fn search() -> Vec<Found> {
    let searched = kroma::blocking(|| {
        lan::search(SEARCH_TARGET, SEARCH_WINDOW)
            .map_err(|refused| kroma::anyhow::anyhow!(refused).into())
    })
    .await;
    searched.map_or_else(
        |failed| {
            tracing::warn!(error = %failed, "the search for a Hue bridge failed");
            Vec::new()
        },
        |replies| found_in(&replies),
    )
}

pub fn found_in(replies: &[LanReply]) -> Vec<Found> {
    let mut found: Vec<Found> = Vec::new();
    for reply in replies {
        let Some(id) = bridge_id(reply) else {
            continue;
        };
        if found.iter().all(|seen| seen.id != id) {
            found.push(Found {
                id,
                address: reply.source.clone(),
            });
        }
    }
    found
}

fn bridge_id(reply: &LanReply) -> Option<String> {
    reply
        .headers
        .iter()
        .find(|(name, _)| name.trim().eq_ignore_ascii_case("hue-bridgeid"))
        .map(|(_, id)| id.trim().to_ascii_lowercase())
        .filter(|id| !id.is_empty())
}
