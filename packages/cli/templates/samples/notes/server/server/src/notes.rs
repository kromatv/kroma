use kroma::prelude::*;

#[kroma::dto]
pub struct Note {
    pub id: i64,
    pub author: String,
    pub body: String,
}

#[kroma::dto]
pub struct NewNote {
    pub body: String,
}

#[kroma::get("/notes")]
pub async fn list(ctx: Ctx, _user: User) -> Result<Vec<Note>> {
    ctx.store()
        .all("SELECT id, author, body FROM notes ORDER BY id DESC", ())
        .await
}

#[kroma::post("/notes")]
pub async fn add(ctx: Ctx, user: User, note: NewNote) -> Result<Note> {
    let sql = "INSERT INTO notes (author, body) VALUES (?1, ?2) RETURNING id, author, body";
    ctx.store()
        .one(sql, (user.username.clone(), note.body))
        .await
}

#[kroma::delete("/notes/{id}")]
pub async fn remove(ctx: Ctx, _user: User, id: i64) -> Result<()> {
    ctx.store()
        .execute("DELETE FROM notes WHERE id = ?1", (id,))
        .await?;
    Ok(())
}
