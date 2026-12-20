use kroma::db::PooledConn;
use kroma::points::RoomPhase;
use kroma::Result;

use crate::room::Room;

pub(crate) fn load(conn: &PooledConn, room_id: &str) -> Result<Option<Room>> {
    let mut statement = conn.prepare("SELECT body FROM rooms WHERE id = ?1")?;
    let mut bodies = statement.query_map((room_id,), |row| row.get::<_, String>(0))?;
    match bodies.next() {
        Some(body) => Ok(Some(serde_json::from_str(&body?)?)),
        None => Ok(None),
    }
}

pub(crate) fn all(conn: &PooledConn) -> Result<Vec<Room>> {
    let mut statement = conn.prepare("SELECT body FROM rooms")?;
    let bodies = statement.query_map((), |row| row.get::<_, String>(0))?;
    bodies
        .map(|body| Ok(serde_json::from_str(&body?)?))
        .collect()
}

/// Stores `room` as it now stands, or forgets it once it has ended.
pub(crate) fn keep(conn: &PooledConn, room: &Room) -> Result<()> {
    match room.phase {
        RoomPhase::Ended => conn.execute("DELETE FROM rooms WHERE id = ?1", (&room.id,))?,
        _ => conn.execute(
            "INSERT INTO rooms (id, body) VALUES (?1, ?2) \
             ON CONFLICT(id) DO UPDATE SET body = excluded.body",
            (&room.id, serde_json::to_string(room)?),
        )?,
    };
    Ok(())
}
