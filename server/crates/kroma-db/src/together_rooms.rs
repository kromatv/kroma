//! The rooms people watch together in, one row per room kept whole as JSON.
//! A room's row goes when the room ends.

use kroma_domain::together::{KeptRoom, RoomId, RoomPhase};
use rusqlite::{Connection, OptionalExtension, TransactionBehavior};

use crate::{Pool, Result};

/// Takes a turn on the room `room_id` names, in one write: `turn` runs on it,
/// then the room is stored as it stands. `None` when no room has that id.
pub fn on_room<T>(
    pool: &Pool,
    room_id: &RoomId,
    turn: impl FnOnce(&mut KeptRoom) -> T,
) -> Result<Option<T>> {
    let mut conn = pool.get()?;
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let Some(room) = load(&tx, room_id)? else {
        return Ok(None);
    };
    let answer = kept_after(&tx, room, turn)?;
    tx.commit()?;
    Ok(Some(answer))
}

/// [`on_room`] on every room. `turn` first runs on what a read finds, and that
/// is the answer when it changed no room, so nothing waits for the writes under
/// way. When it changed one, it runs again on them all, in one write.
pub fn on_every_room<T>(pool: &Pool, mut turn: impl FnMut(&mut KeptRoom) -> T) -> Result<Vec<T>> {
    let mut conn = pool.get()?;
    if let Some(answers) = left_alone(all(&conn)?, &mut turn) {
        return Ok(answers);
    }
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let answers = all(&tx)?
        .into_iter()
        .map(|room| kept_after(&tx, room, &mut turn))
        .collect::<Result<Vec<T>>>()?;
    tx.commit()?;
    Ok(answers)
}

/// Stores a room that has just opened.
pub fn open(pool: &Pool, room: &KeptRoom) -> Result<()> {
    let conn = pool.get()?;
    keep(&conn, room)
}

fn left_alone<T>(
    rooms: Vec<KeptRoom>,
    turn: &mut impl FnMut(&mut KeptRoom) -> T,
) -> Option<Vec<T>> {
    rooms
        .into_iter()
        .map(|room| match taken(room, &mut *turn) {
            (answer, None) => Some(answer),
            (_, Some(_)) => None,
        })
        .collect()
}

fn kept_after<T>(
    conn: &Connection,
    room: KeptRoom,
    turn: impl FnOnce(&mut KeptRoom) -> T,
) -> Result<T> {
    let (answer, changed) = taken(room, turn);
    if let Some(room) = changed {
        keep(conn, &room)?;
    }
    Ok(answer)
}

fn taken<T>(
    mut room: KeptRoom,
    turn: impl FnOnce(&mut KeptRoom) -> T,
) -> (T, Option<KeptRoom>) {
    let before = room.clone();
    let answer = turn(&mut room);
    (answer, (room != before).then_some(room))
}

fn load(conn: &Connection, room_id: &RoomId) -> Result<Option<KeptRoom>> {
    let body: Option<String> = conn
        .query_row(
            "SELECT body FROM together_rooms WHERE id = ?1",
            [room_id.as_str()],
            |row| row.get(0),
        )
        .optional()?;
    Ok(body.map(|body| serde_json::from_str(&body)).transpose()?)
}

fn all(conn: &Connection) -> Result<Vec<KeptRoom>> {
    let mut statement = conn.prepare("SELECT body FROM together_rooms")?;
    let bodies = statement.query_map([], |row| row.get::<_, String>(0))?;
    bodies
        .map(|body| Ok(serde_json::from_str(&body?)?))
        .collect()
}

fn keep(conn: &Connection, room: &KeptRoom) -> Result<()> {
    match room.phase {
        RoomPhase::Ended => conn.execute(
            "DELETE FROM together_rooms WHERE id = ?1",
            [room.id.as_str()],
        )?,
        _ => conn.execute(
            "INSERT INTO together_rooms (id, body) VALUES (?1, ?2) \
             ON CONFLICT(id) DO UPDATE SET body = excluded.body",
            [room.id.as_str(), &serde_json::to_string(room)?],
        )?,
    };
    Ok(())
}

#[cfg(test)]
mod tests;
