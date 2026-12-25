//! What an admin confirmed: each removal is asked for, judged once more, done
//! one at a time by a job, and put back the same way.

use kroma::prelude::*;
use kroma::primitives::now_ms;
use kroma::Host;

use crate::bin;
use crate::matches::MS_A_DAY;
use crate::rules;
use crate::titles::{self, Title};

mod ledger;
mod moves;
mod steps;

pub use ledger::on_their_way;
use ledger::{Asked, State};
use moves::Place;

pub const WORK: &str = "cleanup.work";
const SHOWN: i64 = 200;

/// One film or episode an admin confirmed, and what became of it. `days` is
/// what its rule asked for, `reason` why it is still here or could not go back,
/// `left_in` the recycle bin that holds it and cannot be read any more.
#[kroma::dto]
pub struct Removal {
    pub id: i64,
    pub title: Title,
    pub days: i64,
    pub size: i64,
    pub confirmed_by: String,
    pub asked_at: i64,
    pub settled_at: Option<i64>,
    pub state: State,
    pub reason: Option<String>,
    pub leaves_at: Option<i64>,
    pub left_in: Option<String>,
}

#[kroma::dto]
pub struct RemoveBody {
    items: Vec<String>,
}

#[kroma::get("/removals", requires = "settings.manage")]
pub async fn removals(ctx: Ctx) -> Result<Vec<Removal>> {
    let entries = ledger::latest(&ctx, SHOWN).await?;
    let waiting = ledger::files_waiting(&ctx).await?;
    let host = Host::from(ctx);
    kroma::blocking(move || {
        let days = bin::days(&host);
        let listed = entries.into_iter().map(|entry| {
            let place = waiting.get(&entry.id).map(|files| moves::place_of(files));
            let leaves = entry.settled_at.map(|settled| settled + days * MS_A_DAY);
            Removal {
                leaves_at: leaves.filter(|_| place == Some(Place::Bin)),
                left_in: match place {
                    Some(Place::OutOfReach(bin)) => Some(bin.to_string_lossy().into_owned()),
                    _ => None,
                },
                ..Removal::from(entry)
            }
        });
        Ok(listed.collect())
    })
    .await
}

/// Queues what an admin confirmed, and answers the removals it queued.
#[kroma::post("/removals", requires = "settings.manage")]
pub async fn remove(ctx: Ctx, user: User, body: RemoveBody) -> Result<Vec<i64>> {
    let host = Host::from(ctx.clone());
    if kroma::blocking(move || Ok(bin::usable(&host)))
        .await?
        .is_none()
    {
        return Err(Error::new(StatusCode::CONFLICT, "removals.noBin"));
    }
    let libraries = rules::libraries(&ctx).await?;
    let titles = titles::named(&ctx, &body.items).await?;
    let asked_at = now_ms();
    let asked = titles.into_iter().map(|title| {
        let ruled = libraries.iter().find(|library| library.id == title.library);
        Asked {
            days: ruled.and_then(|library| library.days).unwrap_or_default(),
            confirmed_by: user.username.clone(),
            asked_at,
            title,
        }
    });
    let queued = ledger::ask(&ctx, asked.collect()).await?;
    trigger(&ctx, WORK).await?;
    Ok(queued)
}

#[kroma::post("/removals/{id}/back", requires = "settings.manage")]
pub async fn put_back(ctx: Ctx, id: i64) -> Result<()> {
    if ledger::ask_back(&ctx, id).await? == 0 {
        return Err(Error::not_found("removals.notRemoved"));
    }
    trigger(&ctx, WORK).await
}

async fn trigger(ctx: &Ctx, job: &'static str) -> Result<()> {
    let host = Host::from(ctx.clone());
    kroma::blocking(move || {
        host.trigger_job(job, "cleanup");
        Ok(())
    })
    .await
}

/// Does everything asked for, oldest first, then has the library read again.
pub async fn work(ctx: Ctx) -> Result {
    let undone = undo_interrupted(&ctx).await?;
    let moved = do_what_was_asked(&ctx).await?;
    if undone || moved {
        trigger(&ctx, "library.scan").await?;
    }
    Ok(())
}

async fn undo_interrupted(ctx: &Ctx) -> Result<bool> {
    let interrupted = ledger::in_state(ctx, State::Removing).await?;
    for entry in &interrupted {
        steps::undo(ctx, entry).await?;
    }
    Ok(!interrupted.is_empty())
}

async fn do_what_was_asked(ctx: &Ctx) -> Result<bool> {
    let mut moved = false;
    while let Some(entry) = ledger::next(ctx).await? {
        moved |= match entry.state {
            State::Returning => steps::give_back(ctx, &entry).await?,
            _ => steps::remove(ctx, &entry).await?,
        };
    }
    Ok(moved)
}
