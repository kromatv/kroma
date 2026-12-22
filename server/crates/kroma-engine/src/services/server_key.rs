//! The key this server proves who it is with to the services it signs up for:
//! an Ed25519 pair made on first use, whose secret half never leaves the core.
//! See `docs/kroma-plus.md`.

use anyhow::{Context, Result};
use kroma_pass::Identity;
use serde_json::json;

use crate::db::Pool;

use super::settings::Settings;

/// Where the seed is kept. Declared core-only in [`super::settings::keys`]:
/// whoever holds it is this server, to a relay and to the licence service.
pub const SEED_SETTING: &str = "serverKey";

/// What the relays of KROMA+ are reached with, written by the module that looks
/// after the licence. That module, and no other, may have the server sign.
pub const RELAY_SETTING: &str = "remoteRelay";

/// This server's identity, made and stored the first time. Fails rather than
/// answer with a key the next start would not know, because a licence is bound
/// to it.
pub fn identity(settings: &Settings, pool: &Pool) -> Result<Identity> {
    let stored = settings.get_str(SEED_SETTING, "");
    if !stored.is_empty() {
        return of_seed(&stored);
    }
    let seed = super::auth::random_token();
    let identity = of_seed(&seed)?;
    settings
        .set_internal(pool, SEED_SETTING, json!(seed))
        .context("the server key could not be stored")?;
    Ok(identity)
}

fn of_seed(hex: &str) -> Result<Identity> {
    Identity::from_seed(&hex::decode(hex).context("the stored server key is damaged")?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::testing::{temp_pool, TempPool};

    fn store() -> (TempPool, Settings) {
        let pool = temp_pool("server-key");
        let settings = Settings::load(&pool);
        (pool, settings)
    }

    #[test]
    fn the_key_is_made_once_and_is_the_same_after_a_restart() {
        let (pool, settings) = store();

        let made = identity(&settings, &pool).unwrap().public();

        assert_eq!(identity(&settings, &pool).unwrap().public(), made);
        let restarted = Settings::load(&pool);
        assert_eq!(identity(&restarted, &pool).unwrap().public(), made);
        let (other_pool, other) = store();
        assert_ne!(identity(&other, &other_pool).unwrap().public(), made);
    }

    #[test]
    fn a_damaged_key_is_an_error_and_not_a_new_identity() {
        let (pool, settings) = store();
        settings
            .set_internal(&pool, SEED_SETTING, json!("abcd"))
            .unwrap();

        assert!(identity(&settings, &pool).is_err());
        assert_eq!(settings.get_str(SEED_SETTING, ""), "abcd");
    }
}
