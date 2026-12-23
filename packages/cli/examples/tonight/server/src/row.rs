use kroma::points::{home_row, HomeRow, HomeRowAsk, HomeRows, Words};
use kroma::prelude::*;

use crate::settings::Settings;

pub struct FitsYourEvening;

impl home_row::Provider for FitsYourEvening {
    async fn rows(
        &self,
        ctx: Ctx,
        _ask: HomeRowAsk,
    ) -> Result<HomeRows> {
        let Settings { minutes, .. } = ctx.settings().await?;
        let row = HomeRow {
            id: "fits-your-evening".into(),
            title: Words {
                key: "row.title".into(),
                ..Words::default()
            },
            reason: Some(Words {
                key: "row.reason".into(),
                params: [("minutes".into(), minutes.into())].into(),
            }),
            ids: shorter_than(&ctx, minutes).await?,
        };
        Ok(HomeRows { rows: vec![row] })
    }
}

pub async fn shorter_than(
    ctx: &Ctx,
    minutes: i64,
) -> Result<Vec<String>> {
    let sql = "SELECT id FROM items
               WHERE kind = 'movie' AND duration_ms <= ?1 * 60000
               ORDER BY random() LIMIT 20";
    ctx.db().all(sql, (minutes,)).await
}
