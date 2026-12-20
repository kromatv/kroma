//! Watching together: rooms where people watch one title at the same moment,
//! each on their own device. The module answers the core's `together` point,
//! keeps each room in its own database, tells the members of every change
//! with a frame on their event socket, and invites people through their
//! notifications. The core has already checked who may see the title.

use std::sync::Arc;

use kroma::db::{Migrations, Step};
use kroma::points::together;
use kroma::prelude::*;

mod invitation;
mod room;
mod rooms;
mod rules;
mod serve;
mod store;
mod sweep;
#[cfg(test)]
mod test_support;
mod told;
mod turn;

use sweep::Sweeper;

const SCHEMA: Migrations = kroma::migrations!();

/// The watch-together module.
pub struct TogetherModule;

impl Module for TogetherModule {
    fn points(&self) -> Router {
        together::provide(serve::Together)
    }

    fn state(&self, _ctx: &Ctx) -> impl Any + Send + Sync {
        Sweeper::default()
    }

    fn migrations(&self) -> &'static str {
        SCHEMA.baseline
    }

    fn steps(&self) -> &'static [Step] {
        SCHEMA.steps
    }

    async fn on_enable(&self, ctx: Ctx) {
        if let Ok(sweeper) = ctx.state::<Sweeper>() {
            kroma::tokio::spawn(sweep::sweep(ctx, Arc::clone(&sweeper)));
        }
    }
}
