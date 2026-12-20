//! The core tells modules when a title starts and stops playing, and while
//! someone browses, and the engine's download ceiling follows.

use std::sync::Arc;

use kroma::prelude::*;
use serde_json::Value;

use crate::downloads::{Viewing, BROWSING_TOPIC, VIEWING_TOPICS};
use crate::DownloadManager;

pub fn events() -> Events {
    VIEWING_TOPICS
        .into_iter()
        .fold(Events::new(), |events, topic| events.on(topic, heard))
        .on(BROWSING_TOPIC, browsing)
}

pub async fn heard(ctx: Ctx, viewing: Viewing) -> Result {
    let downloads = ctx.state::<DownloadManager>()?;
    downloads.hear_viewing(&viewing);
    follow(ctx, downloads).await
}

pub async fn browsing(ctx: Ctx, _: Value) -> Result {
    let downloads = ctx.state::<DownloadManager>()?;
    downloads.hear_browsing();
    follow(ctx, downloads).await
}

async fn follow(ctx: Ctx, downloads: Arc<DownloadManager>) -> Result {
    kroma::blocking(move || {
        downloads.apply_rate_limits(&*ctx);
        Ok(())
    })
    .await
}
