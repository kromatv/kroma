use anyhow::{Context, Result};
use kroma_pass::PublicKey;
use kroma_tunnel::{Relay, ServerName};
use serde::Deserialize;
use serde_json::Value;

/// What the licence service gave this server to be reached with, as the module
/// that looks after the licence wrote it in the `remoteRelay` setting.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Way {
    pub pass: String,
    /// The domain every server's name is under.
    pub zone: String,
    /// The host its owner chose for this server, when they chose one.
    #[serde(default)]
    pub host: Option<String>,
    /// The domain of theirs its owner attached to it, when they did.
    #[serde(default)]
    pub domain: Option<String>,
    pub relays: Vec<Relay>,
    /// Where the licence service is told which authority account may have a
    /// certificate for this server's name signed.
    #[serde(default)]
    pub names: Option<String>,
    /// How far each place with relays is, for the licence service to choose by
    /// while there is more than one.
    #[serde(default)]
    pub measure: Option<Measure>,
}

/// What this server measures, and where the licence service is told.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Measure {
    pub to: String,
    pub posts: Vec<Post>,
}

/// One relay of a place, which stands for all of them.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Post {
    /// The place, by the name the licence service gives it.
    pub id: String,
    /// Where that relay listens, `host:port`.
    pub address: String,
}

impl Way {
    /// Reads the setting, `None` while it is `null`.
    pub fn read(setting: &Value) -> Result<Option<Self>> {
        Option::<Self>::deserialize(setting).context("the relays in the settings make no sense")
    }

    /// The host name the server whose key is `key` is reached by: the one that
    /// was chosen for it, or else the one its key gives it.
    pub fn host(&self, key: &PublicKey) -> String {
        let chosen = self.host.clone();
        chosen.unwrap_or_else(|| ServerName::of(key).host(&self.zone))
    }
}

#[cfg(test)]
mod tests {
    use kroma_pass::Identity;
    use serde_json::json;

    use super::*;

    #[test]
    fn what_the_licence_service_answers_is_read_and_a_later_field_is_no_matter() {
        let key = Identity::from_seed(&[4; 32]).unwrap().public();
        let relay = json!({ "name": "eu1", "address": "203.0.113.7:443", "key": key });

        let way = Way::read(&json!({
            "pass": "v1.a.b",
            "zone": "kroma.test",
            "relays": [relay],
            "names": "https://plus.kroma.test/v1/name",
            "measure": {
                "to": "https://plus.kroma.test/v1/server",
                "posts": [{ "id": "de", "address": "203.0.113.7:443" }],
            },
            "later": true,
        }))
        .unwrap()
        .unwrap();

        assert_eq!(way.relays[0].key, key);
        assert_eq!(way.relays[0].name, "eu1");
        assert_eq!(way.names.as_deref(), Some("https://plus.kroma.test/v1/name"));
        assert_eq!(way.host(&key), ServerName::of(&key).host("kroma.test"));
        assert_eq!(way.domain, None);
        assert_eq!(way.measure.unwrap().posts[0].id, "de");
    }

    #[test]
    fn a_name_that_was_chosen_takes_the_place_of_the_one_the_key_gives() {
        let key = Identity::from_seed(&[4; 32]).unwrap().public();
        let setting = json!({
            "pass": "v1.a.b",
            "zone": "kroma.test",
            "host": "max.kroma.test",
            "relays": [],
        });

        let way = Way::read(&setting).unwrap().unwrap();

        assert_eq!(way.host(&key), "max.kroma.test");
    }

    #[test]
    fn null_is_no_relay_and_anything_else_an_error() {
        assert_eq!(Way::read(&Value::Null).unwrap(), None);
        assert!(Way::read(&json!({ "pass": "v1.a.b" })).is_err());
        assert!(Way::read(&json!("off")).is_err());
    }
}
