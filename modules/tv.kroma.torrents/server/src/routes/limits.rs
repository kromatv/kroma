//! `/downloads/limits` the engine's throughput and parallelism ceilings.

use kroma::prelude::*;
use serde_json::json;

use super::require_downloads;
use crate::downloads::{DOWN_KBPS_KEY, MAX_ACTIVE_KEY, UP_KBPS_KEY};
use crate::{DownloadManager, LimitsView};

const MAX_KBPS: i64 = 10_000_000;
const MAX_PARALLEL: i64 = 500;

fn stored(ctx: &Ctx) -> LimitsView {
    LimitsView {
        down_kbps: ctx.setting_i64(DOWN_KBPS_KEY, 0),
        up_kbps: ctx.setting_i64(UP_KBPS_KEY, 0),
        max_active: ctx.setting_i64(MAX_ACTIVE_KEY, 0),
    }
}

#[kroma::get("/downloads/limits")]
pub async fn limits(ctx: Ctx, user: User) -> Result<LimitsView> {
    require_downloads(&user)?;
    Ok(stored(&ctx))
}

#[kroma::put("/downloads/limits", requires = "settings.manage")]
pub async fn save_limits(ctx: Ctx, body: LimitsView) -> Result<LimitsView> {
    let patch = [
        (DOWN_KBPS_KEY, body.down_kbps.clamp(0, MAX_KBPS)),
        (UP_KBPS_KEY, body.up_kbps.clamp(0, MAX_KBPS)),
        (MAX_ACTIVE_KEY, body.max_active.clamp(0, MAX_PARALLEL)),
    ]
    .into_iter()
    .map(|(key, value)| (key.to_string(), json!(value)))
    .collect();
    ctx.set_settings(patch);
    ctx.state::<DownloadManager>()?.apply_rate_limits(&*ctx);
    Ok(stored(&ctx))
}
