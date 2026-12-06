//! The lights module: tells a house's automation what plays on each of its
//! televisions, and in which room.

use kroma::db::{Migrations, Step};
use kroma::prelude::*;

mod bridge;
mod devices;
mod hue;
mod mqtt;
mod reach;
mod relay;
mod rules;
mod viewing;

const SCHEMA: Migrations = kroma::migrations!();

pub struct LightsModule;

impl Module for LightsModule {
    fn routes(&self) -> Routes {
        routes![
            devices::list,
            devices::place,
            relay::rehearse,
            bridge::search,
            bridge::pair,
            bridge::bridge,
            bridge::unpair,
            bridge::groups,
            bridge::televisions,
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
