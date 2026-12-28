//! Which features this server has on, and for whom: what the owner chose, kept
//! as one setting, over what each flag's stage gives.

use std::collections::BTreeMap;

use serde::Deserialize as _;
use serde_json::{json, Map, Value};

use crate::config::Config;
use crate::domain::flags::{Audience, Flag, Stage};
use crate::domain::User;
use crate::infra::events::ServerEvent;
use crate::state::SharedState;

#[cfg(test)]
mod tests;

/// The setting that holds the owner's choices by flag key. A flag it does not
/// name, or names with a value this server cannot read, is at its stage's
/// audience. A key this server has no flag for stays in it, untouched.
pub const SETTING_KEY: &str = "flags";

/// Whether `user` has the feature.
pub fn is_on(state: &SharedState, flag: Flag, user: &User) -> bool {
    audience(state, flag).includes(user)
}

/// Whether anyone at all may have the feature: what a task that works for no
/// account in particular asks before it starts.
pub fn is_offered(state: &SharedState, flag: Flag) -> bool {
    audience(state, flag) != Audience::Nobody
}

pub fn audience(state: &SharedState, flag: Flag) -> Audience {
    chosen(state, &state.settings.get(SETTING_KEY), flag)
}

/// Every flag, and whether `user` has it.
pub fn of(state: &SharedState, user: &User) -> BTreeMap<&'static str, bool> {
    let choices = state.settings.get(SETTING_KEY);
    Flag::ALL
        .iter()
        .map(|flag| (flag.key(), chosen(state, &choices, *flag).includes(user)))
        .collect()
}

/// Gives the feature to `audience` from now on, and tells every signed-in app.
/// The audience it has without a choice is kept as none at all, so the flag
/// follows its stage in a later version.
pub fn choose(state: &SharedState, flag: Flag, audience: &Audience) {
    state.settings.update_json(&state.db, SETTING_KEY, |held| {
        let mut choices = match held {
            Value::Object(choices) => choices,
            _ => Map::new(),
        };
        choices.remove(flag.key());
        if *audience != unchosen(state, flag) {
            choices.insert(flag.key().to_string(), json!(audience));
        }
        Value::Object(choices)
    });
    state.events.publish(ServerEvent::FlagsUpdated);
}

fn chosen(state: &SharedState, choices: &Value, flag: Flag) -> Audience {
    choices
        .get(flag.key())
        .and_then(|choice| Audience::deserialize(choice).ok())
        .unwrap_or_else(|| unchosen(state, flag))
}

fn unchosen(state: &SharedState, flag: Flag) -> Audience {
    by_stage(flag.stage(), &state.config)
}

fn by_stage(stage: Stage, config: &Config) -> Audience {
    if stage == Stage::Released || config.beta_features {
        Audience::Everyone
    } else {
        Audience::Nobody
    }
}
