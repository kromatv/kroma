mod evening;
mod kept;
mod row;
mod settings;
mod webhook;

use kroma::db::{Migrations, Step};
use kroma::points::home_row;
use kroma::prelude::*;

const SCHEMA: Migrations = kroma::migrations!();

pub struct Tonight;

impl Module for Tonight {
    fn routes(&self) -> Routes {
        routes![
            kept::list,
            kept::keep,
            kept::remove,
            evening::pick_now
        ]
    }

    fn jobs(&self) -> Jobs {
        Jobs::new().cron("tonight.pick", "0 18 * * *", evening::pick)
    }

    fn events(&self) -> Events {
        Events::new().on("viewing.ended", evening::watched)
    }

    fn points(&self) -> Router {
        home_row::provide(row::FitsYourEvening)
    }

    fn migrations(&self) -> &'static str {
        SCHEMA.baseline
    }

    fn steps(&self) -> &'static [Step] {
        SCHEMA.steps
    }
}

#[cfg(test)]
mod tests;
