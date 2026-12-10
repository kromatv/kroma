//! The televisions of each account this module has heard play, and the room
//! the account gave each one.

use kroma::prelude::*;
use kroma::primitives::now_ms;

use crate::viewing::Device;

#[kroma::dto]
pub struct Placed {
    id: String,
    name: String,
    room: Option<String>,
    seen_at: i64,
}

#[kroma::dto]
pub struct Placement {
    id: String,
    room: String,
}

pub async fn remember(ctx: &Ctx, account: &str, device: &Device) -> Result<Option<String>> {
    let Some(id) = device.id.clone() else {
        return Ok(None);
    };
    let sql = "INSERT INTO devices (id, name, account, seen_at) VALUES (?1, ?2, ?3, ?4) \
               ON CONFLICT(id) DO UPDATE SET name = excluded.name, account = excluded.account, \
               seen_at = excluded.seen_at \
               RETURNING room";
    ctx.store()
        .one(sql, (id, device.name.clone(), account.to_string(), now_ms()))
        .await
}

#[kroma::get("/devices")]
pub async fn list(ctx: Ctx, user: User) -> Result<Vec<Placed>> {
    let sql = "SELECT id, name, room, seen_at FROM devices WHERE account = ?1 \
               ORDER BY seen_at DESC";
    ctx.store().all(sql, (user.id.clone(),)).await
}

#[kroma::put("/devices/room")]
pub async fn place(ctx: Ctx, user: User, placement: Placement) -> Result {
    let named = Some(placement.room.trim().to_string()).filter(|room| !room.is_empty());
    let sql = "UPDATE devices SET room = ?2 WHERE id = ?1 AND account = ?3";
    match ctx
        .store()
        .execute(sql, (placement.id, named, user.id.clone()))
        .await?
    {
        0 => Err(Error::not_found("lights.unknownDevice")),
        _ => Ok(()),
    }
}
