//! The televisions this module has heard play, and the room the admin gave
//! each one.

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
pub struct Room {
    room: String,
}

pub async fn remember(ctx: &Ctx, device: &Device) -> Result<Option<String>> {
    let Some(id) = device.id.clone() else {
        return Ok(None);
    };
    let sql = "INSERT INTO devices (id, name, seen_at) VALUES (?1, ?2, ?3) \
               ON CONFLICT(id) DO UPDATE SET name = excluded.name, seen_at = excluded.seen_at \
               RETURNING room";
    ctx.store()
        .one(sql, (id, device.name.clone(), now_ms()))
        .await
}

#[kroma::get("/devices", requires = "settings.manage")]
pub async fn list(ctx: Ctx) -> Result<Vec<Placed>> {
    let sql = "SELECT id, name, room, seen_at FROM devices ORDER BY seen_at DESC";
    ctx.store().all(sql, ()).await
}

#[kroma::put("/devices/{id}/room", requires = "settings.manage")]
pub async fn place(ctx: Ctx, id: String, room: Room) -> Result {
    let named = Some(room.room.trim().to_string()).filter(|room| !room.is_empty());
    let sql = "UPDATE devices SET room = ?2 WHERE id = ?1";
    match ctx.store().execute(sql, (id, named)).await? {
        0 => Err(Error::not_found("lights.unknownDevice")),
        _ => Ok(()),
    }
}
