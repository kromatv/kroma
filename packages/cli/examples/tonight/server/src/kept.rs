use kroma::prelude::*;
use kroma::ui::{ActionCall, ActionResult};

#[kroma::dto]
pub struct Kept {
    pub item_id: String,
    pub title: String,
    pub kept_by: String,
}

#[kroma::get("/kept")]
pub async fn list(ctx: Ctx, _user: User) -> Result<Vec<Kept>> {
    let sql =
        "SELECT item_id, title, kept_by FROM kept ORDER BY title";
    ctx.store().all(sql, ()).await
}

#[kroma::post("/keep")]
pub async fn keep(
    ctx: Ctx,
    user: User,
    film: ActionCall,
) -> Result<ActionResult> {
    let sql = "SELECT title FROM items WHERE id = ?1";
    let title: String = ctx.db().one(sql, (film.id.clone(),)).await?;

    let sql = "INSERT OR IGNORE INTO kept VALUES (?1, ?2, ?3)";
    let row = (film.id, title.clone(), user.username.clone());
    ctx.store().execute(sql, row).await?;

    Ok(ActionResult::notice("actions.kept").with("title", title))
}

#[kroma::delete("/kept/{item}")]
pub async fn remove(
    ctx: Ctx,
    _user: User,
    item: String,
) -> Result<()> {
    let sql = "DELETE FROM kept WHERE item_id = ?1";
    ctx.store().execute(sql, (item,)).await?;
    Ok(())
}
