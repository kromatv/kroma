//! Feature flags: the features an owner can turn on and off, and who has one.
//! `docs/feature-flags.md` says how to add one.

use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};

use crate::User;

mod declared;

#[cfg(test)]
mod tests;

pub use declared::Flag;

/// How far a feature has come, which says who has it until an owner chooses.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Stage {
    /// Finished: everyone has it.
    Released,
    /// Still being tried: nobody has it.
    Beta,
}

/// The accounts that have a feature.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "to", rename_all = "camelCase")]
pub enum Audience {
    Everyone,
    /// Whoever holds a permission that runs the server.
    Admins,
    /// The accounts of these ids, and no other, an administrator's included.
    Accounts {
        accounts: BTreeSet<String>,
    },
    Nobody,
}

impl Audience {
    pub fn includes(&self, user: &User) -> bool {
        match self {
            Audience::Everyone => true,
            Audience::Admins => user.is_any_admin(),
            Audience::Accounts { accounts } => accounts.contains(&user.id),
            Audience::Nobody => false,
        }
    }
}

impl Flag {
    /// Its name everywhere: in the settings, on the wire and in the message
    /// keys `flags.<key>` and `flags.<key>Hint`.
    pub fn key(self) -> &'static str {
        self.declared().0
    }

    pub fn stage(self) -> Stage {
        self.declared().1
    }

    pub fn named(key: &str) -> Option<Flag> {
        Self::ALL.iter().copied().find(|flag| flag.key() == key)
    }
}
