use kroma::points::{
    self as contract, together, RoomAsk, RoomCommandAsk, RoomInviteAsk, RoomJoinAsk,
    RoomMessageAsk, RoomReactionAsk, RoomReportAsk, RoomStartAsk, RoomsAsk, Watcher,
};
use kroma::primitives::{now_ms, random_bytes};
use kroma::host::HostCtx;
use kroma::{Ctx, Result};

use crate::room::Room;
use crate::rooms::{every_room, in_room, open};
use crate::sweep::Sweeper;
use crate::told;

const ROOM_ID_BYTES: usize = 9;

/// The `together` point as this module answers it: the rooms live in its
/// own database, and every change reaches the members as a frame.
pub(crate) struct Together;

impl together::Provider for Together {
    async fn start(&self, ctx: Ctx, ask: RoomStartAsk) -> Result<contract::Room> {
        let room = Room::open(room_id(), &ask, now_ms())?;
        let id = room.id.clone();
        open(&ctx, room).await?;
        ctx.state::<Sweeper>()?.wake();
        in_room(&ctx, id, move |turn| {
            turn.invite(&ask.by.user_id, &ask.invite)?;
            turn.shown_to(&ask.by.user_id)
        })
        .await
    }

    async fn room(&self, ctx: Ctx, ask: RoomAsk) -> Result<contract::Room> {
        in_room(&ctx, ask.room_id, move |turn| turn.shown_to(&ask.user_id)).await
    }

    async fn rooms(&self, ctx: Ctx, ask: RoomsAsk) -> Result<Vec<contract::Room>> {
        let shown = every_room(&ctx, move |turn| turn.shown_to(&ask.user_id).ok()).await?;
        Ok(shown.into_iter().flatten().collect())
    }

    async fn join(&self, ctx: Ctx, ask: RoomJoinAsk) -> Result<contract::Room> {
        in_room(&ctx, ask.room_id, move |turn| {
            turn.join(&ask.by)?;
            turn.shown_to(&ask.by.user_id)
        })
        .await
    }

    async fn leave(&self, ctx: Ctx, ask: RoomAsk) -> Result<()> {
        in_room(&ctx, ask.room_id, move |turn| turn.leave(&ask.user_id)).await
    }

    async fn decline(&self, ctx: Ctx, ask: RoomAsk) -> Result<()> {
        in_room(&ctx, ask.room_id, move |turn| turn.decline(&ask.user_id)).await
    }

    async fn invite(&self, ctx: Ctx, ask: RoomInviteAsk) -> Result<()> {
        in_room(&ctx, ask.room_id, move |turn| {
            turn.invite(&ask.by, &ask.invite)
        })
        .await
    }

    async fn command(&self, ctx: Ctx, ask: RoomCommandAsk) -> Result<contract::Room> {
        in_room(&ctx, ask.room_id, move |turn| {
            turn.command(&ask.user_id, &ask.command)?;
            turn.shown_to(&ask.user_id)
        })
        .await
    }

    async fn report(&self, ctx: Ctx, ask: RoomReportAsk) -> Result<()> {
        in_room(&ctx, ask.room_id.clone(), move |turn| turn.report(&ask)).await
    }

    async fn react(&self, ctx: Ctx, ask: RoomReactionAsk) -> Result<()> {
        tell_others(&ctx, &ask, told::react).await
    }

    async fn message(&self, ctx: Ctx, ask: RoomMessageAsk) -> Result<()> {
        tell_others(&ctx, &ask, told::message).await
    }
}

trait Said {
    fn room_id(&self) -> &str;
    fn by(&self) -> &Watcher;
}

impl Said for RoomReactionAsk {
    fn room_id(&self) -> &str {
        &self.room_id
    }

    fn by(&self) -> &Watcher {
        &self.by
    }
}

impl Said for RoomMessageAsk {
    fn room_id(&self) -> &str {
        &self.room_id
    }

    fn by(&self) -> &Watcher {
        &self.by
    }
}

async fn tell_others<A: Said>(
    ctx: &Ctx,
    ask: &A,
    tell: fn(&dyn HostCtx, &[Watcher], &A),
) -> Result<()> {
    let by = ask.by().clone();
    let to = in_room(ctx, ask.room_id().to_owned(), move |turn| turn.others(&by)).await?;
    tell(&**ctx, &to, ask);
    Ok(())
}

fn room_id() -> String {
    random_bytes(ROOM_ID_BYTES)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

#[cfg(test)]
mod tests;
