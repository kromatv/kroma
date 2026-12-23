use kroma::host::{
    ActionSpec, ActionVerb, Audience, NotificationSpec,
};
use kroma::prelude::*;

use crate::kept::Kept;
use crate::settings::{self, Settings};
use crate::webhook;

pub async fn pick(ctx: Ctx) -> Result {
    let settings = settings::read().await?;
    pick_with(ctx, settings).await
}

pub async fn pick_with(ctx: Ctx, settings: Settings) -> Result {
    let sql =
        "SELECT item_id, title, kept_by FROM kept ORDER BY random()";
    let kept: Vec<Kept> = ctx.store().all(sql, ()).await?;
    let Some(film) = kept.first() else {
        return Ok(());
    };

    let player = format!("/watch/{}", film.item_id);
    let notice = NotificationSpec::declared("tv.acme.tonight/picked")
        .param("title", &film.title)
        .param("count", kept.len().to_string())
        .action(ActionSpec::says(ActionVerb::Watch, player));
    ctx.notify(&Audience::Everyone, &notice);

    match settings.webhook {
        Some(url) => webhook::tell(url, film.title.clone()).await,
        None => Ok(()),
    }
}

#[kroma::post("/pick")]
pub async fn pick_now(ctx: Ctx, _user: User) -> Result<()> {
    pick(ctx).await
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Viewing {
    item_id: String,
}

pub async fn watched(ctx: Ctx, viewing: Viewing) -> Result {
    let sql = "DELETE FROM kept WHERE item_id = ?1";
    ctx.store().execute(sql, (viewing.item_id,)).await?;
    Ok(())
}
