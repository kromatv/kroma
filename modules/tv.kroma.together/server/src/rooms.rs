use kroma::db::PooledConn;
use kroma::primitives::now_ms;
use kroma::{Ctx, Host, Result};

use crate::room::Room;
use crate::store;
use crate::turn::{Refused, Turn};

/// Takes a turn on the room `room_id` names: `act` runs on it once time has
/// done its part, the room is stored, and its members are told.
pub(crate) async fn in_room<T, F>(ctx: &Ctx, room_id: String, act: F) -> Result<T>
where
    T: Send + 'static,
    F: FnOnce(&mut Turn) -> Result<T, Refused> + Send + 'static,
{
    let host = Host::from(ctx.clone());
    ctx.store()
        .run(move |conn| {
            let mut room = store::load(conn, &room_id)?.ok_or(Refused::Gone)?;
            let answer = Keeper { conn, host: &host }.turn(&mut room, act)?;
            Ok(answer?)
        })
        .await
}

/// Takes a turn on every room, each answering `look`.
pub(crate) async fn every_room<T, F>(ctx: &Ctx, look: F) -> Result<Vec<T>>
where
    T: Send + 'static,
    F: Fn(&mut Turn) -> T + Send + 'static,
{
    let host = Host::from(ctx.clone());
    ctx.store()
        .run(move |conn| {
            let keeper = Keeper { conn, host: &host };
            let rooms = store::all(conn)?;
            rooms
                .into_iter()
                .map(|mut room| keeper.turn(&mut room, &look))
                .collect()
        })
        .await
}

/// Stores a room that has just opened.
pub(crate) async fn open(ctx: &Ctx, room: Room) -> Result<()> {
    ctx.store().run(move |conn| store::keep(conn, &room)).await
}

struct Keeper<'a> {
    conn: &'a PooledConn,
    host: &'a Host,
}

impl Keeper<'_> {
    fn turn<T>(&self, room: &mut Room, act: impl FnOnce(&mut Turn) -> T) -> Result<T> {
        let before = room.clone();
        let mut turn = Turn::new(room, now_ms());
        let answer = act(&mut turn);
        let told = turn.finish();
        if *room != before {
            store::keep(self.conn, room)?;
        }
        told.send(self.host);
        Ok(answer)
    }
}
