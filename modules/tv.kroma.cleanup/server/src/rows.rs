//! The rows of this module's own tables.

use kroma::prelude::*;

/// Runs `sql`, which deletes the row named `key`.
pub async fn forget(ctx: &Ctx, sql: &str, key: String) -> Result<()> {
    ctx.store().execute(sql, (key,)).await.map(drop)
}
