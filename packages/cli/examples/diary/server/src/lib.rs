use kroma::prelude::*;

pub struct Diary;

impl Module for Diary {
    fn schema(&self) -> Migrations {
        kroma::migrations!()
    }

    fn routes(&self) -> Routes {
        routes![list, write]
    }

    fn events(&self) -> Events {
        Events::new().on("viewing.ended", add)
    }
}

#[kroma::dto]
struct Seen {
    id: i64,
    title: String,
    seen_at: String,
    note: String,
}

#[kroma::dto]
struct Note {
    text: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Viewing {
    user_id: String,
    item_id: String,
}

async fn add(ctx: Ctx, viewing: Viewing) -> Result {
    let sql = "SELECT title FROM items WHERE id = ?1";
    let title: String = ctx.db().one(sql, (viewing.item_id,)).await?;

    let sql = "INSERT INTO seen (user_id, title) VALUES (?1, ?2)";
    ctx.store().execute(sql, (viewing.user_id, title)).await?;
    Ok(())
}

#[kroma::get("/seen")]
async fn list(ctx: Ctx, user: User) -> Result<Vec<Seen>> {
    let sql = "SELECT id, title, seen_at, note FROM seen
               WHERE user_id = ?1 ORDER BY id DESC";
    ctx.store().all(sql, (user.id.clone(),)).await
}

#[kroma::put("/seen/{id}")]
async fn write(
    ctx: Ctx,
    user: User,
    id: i64,
    note: Note,
) -> Result<()> {
    let sql = "UPDATE seen SET note = ?1
               WHERE id = ?2 AND user_id = ?3";
    let row = (note.text, id, user.id.clone());
    match ctx.store().execute(sql, row).await? {
        0 => Err(Error::not_found("not found")),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests;
