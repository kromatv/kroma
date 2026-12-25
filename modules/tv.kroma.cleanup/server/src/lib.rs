//! The cleanup module: an admin writes a rule for a library, reads the films
//! and episodes it matches, and moves the ones they confirm to the recycle bin.

use kroma::prelude::*;

mod bin;
mod claims;
mod disk;
mod keeps;
mod matches;
mod proposals;
mod removals;
mod rows;
mod rules;
mod space;
mod titles;

pub struct CleanupModule;

impl Module for CleanupModule {
    fn schema(&self) -> Migrations {
        kroma::migrations!()
    }

    fn routes(&self) -> Routes {
        routes![
            rules::rules,
            rules::set_rule,
            rules::remove_rule,
            bin::bin,
            keeps::keeps,
            keeps::keep,
            keeps::stop_keeping,
            keeps::keep_from_menu,
            proposals::proposals,
            removals::removals,
            removals::remove,
            removals::put_back,
        ]
    }

    fn jobs(&self) -> Jobs {
        Jobs::new()
            .category("library")
            .cron(removals::WORK, "*/30 * * * *", removals::work)
            .cron("cleanup.bin", "20 5 * * *", bin::empty)
    }
}

#[cfg(test)]
mod tests;
