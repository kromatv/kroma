//! The core tells modules when a title starts and stops playing, and the
//! engine's download ceiling follows.

use kroma::prelude::*;

use crate::downloads::{Viewing, VIEWING_TOPICS};
use crate::DownloadManager;

pub fn events() -> Events {
    VIEWING_TOPICS
        .into_iter()
        .fold(Events::new(), |events, topic| events.on(topic, heard))
}

pub async fn heard(ctx: Ctx, viewing: Viewing) -> Result {
    let downloads = ctx.state::<DownloadManager>()?;
    downloads.hear_viewing(&viewing);
    kroma::blocking(move || {
        downloads.apply_rate_limits(&*ctx);
        Ok(())
    })
    .await
}
