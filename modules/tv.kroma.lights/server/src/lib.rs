//! The lights module: each account tells its home's automation what plays on
//! each of its televisions, and in which room, and dims the lights there.

use kroma::db::{Migrations, Step};
use kroma::prelude::*;

mod automation;
mod bridge;
mod devices;
mod hue;
mod mqtt;
mod reach;
mod relay;
mod rules;
mod search;
mod televisions;
mod viewing;

const SCHEMA: Migrations = kroma::migrations!();

pub struct LightsModule;

impl Module for LightsModule {
    fn routes(&self) -> Routes {
        routes![
            automation::account,
            automation::automation,
            automation::set_automation,
            devices::list,
            devices::place,
            relay::rehearse,
            search::search,
            bridge::pair,
            bridge::bridge,
            bridge::unpair,
            bridge::groups,
            televisions::televisions,
            rules::rules,
            rules::add_rule,
            rules::remove_rule,
            rules::cinema,
        ]
    }

    fn events(&self) -> Events {
        viewing::TOPICS
            .into_iter()
            .fold(Events::new(), |events, topic| {
                events.on(topic, viewing::heard)
            })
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
