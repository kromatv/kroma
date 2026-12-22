use std::sync::{PoisonError, RwLock};

use kroma_tunnel::{Refusal, Standing};
use serde::Serialize;

/// The certificate of the name this server is reached by.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub enum Signed {
    /// None was asked for yet.
    #[default]
    NotYet,
    Yes,
    /// The last try failed, for this reason.
    No(String),
}

/// The road to this server through a relay, open once a visitor can check the
/// certificate at its end.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(tag = "state", rename_all = "camelCase")]
pub enum RelayRoute {
    /// The server is given no relay.
    #[default]
    Off,
    Connecting {
        address: String,
    },
    /// The relay said no: `pass`, `key`, `blocked` or `full`.
    Refused {
        address: String,
        why: &'static str,
    },
    Unreachable {
        address: String,
        why: String,
    },
    /// Connected, with no certificate to show a visitor yet.
    Unsigned {
        address: String,
        why: Option<String>,
    },
    Connected {
        address: String,
    },
}

#[derive(Debug, Default)]
struct Seen {
    host: Option<String>,
    standing: Standing,
    signed: Signed,
}

/// Where this server stands with its relays, as last heard.
#[derive(Debug, Default)]
pub struct Relay(RwLock<Seen>);

impl Relay {
    /// This server is reached as `host`, and stands so with the relay that
    /// serves it best.
    pub fn stands(&self, host: Option<String>, standing: Standing) {
        let mut seen = self.0.write().unwrap_or_else(PoisonError::into_inner);
        seen.host = host;
        seen.standing = standing;
    }

    pub fn signed(&self, signed: Signed) {
        let mut seen = self.0.write().unwrap_or_else(PoisonError::into_inner);
        seen.signed = signed;
    }

    pub fn route(&self) -> RelayRoute {
        let seen = self.0.read().unwrap_or_else(PoisonError::into_inner);
        let Some(address) = seen.host.as_ref().map(|host| format!("https://{host}")) else {
            return RelayRoute::Off;
        };
        match &seen.standing {
            Standing::Off | Standing::Dialling => RelayRoute::Connecting { address },
            Standing::Refused(refusal) => RelayRoute::Refused {
                address,
                why: code(*refusal),
            },
            Standing::Unreachable(why) => RelayRoute::Unreachable {
                address,
                why: why.clone(),
            },
            Standing::Open => open(address, &seen.signed),
        }
    }
}

fn open(address: String, signed: &Signed) -> RelayRoute {
    match signed {
        Signed::Yes => RelayRoute::Connected { address },
        Signed::NotYet => RelayRoute::Unsigned { address, why: None },
        Signed::No(why) => RelayRoute::Unsigned {
            address,
            why: Some(why.clone()),
        },
    }
}

fn code(refusal: Refusal) -> &'static str {
    match refusal {
        Refusal::Pass => "pass",
        Refusal::Key => "key",
        Refusal::Blocked => "blocked",
        Refusal::Full => "full",
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn told(standing: Standing, signed: Signed) -> serde_json::Value {
        let relay = Relay::default();
        relay.stands(Some("abc.kroma.test".into()), standing);
        relay.signed(signed);
        serde_json::to_value(relay.route()).unwrap()
    }

    #[test]
    fn a_server_with_no_relay_is_off_whatever_was_signed() {
        let relay = Relay::default();
        relay.signed(Signed::Yes);

        assert_eq!(relay.route(), RelayRoute::Off);
    }

    #[test]
    fn each_standing_is_told_with_the_address_and_the_reason() {
        let address = "https://abc.kroma.test";
        let unreachable = Standing::Unreachable("connection refused".into());

        for (standing, signed, expected) in [
            (Standing::Dialling, Signed::Yes, json!({ "state": "connecting" })),
            (Standing::Off, Signed::NotYet, json!({ "state": "connecting" })),
            (unreachable, Signed::Yes, json!({ "state": "unreachable", "why": "connection refused" })),
            (Standing::Open, Signed::NotYet, json!({ "state": "unsigned", "why": null })),
            (Standing::Open, Signed::No("later".into()), json!({ "state": "unsigned", "why": "later" })),
            (Standing::Open, Signed::Yes, json!({ "state": "connected" })),
        ] {
            let mut expected = expected;
            expected["address"] = json!(address);
            assert_eq!(told(standing, signed), expected);
        }
    }

    #[test]
    fn a_refusal_is_told_by_its_code() {
        for (refusal, code) in [
            (Refusal::Pass, "pass"),
            (Refusal::Key, "key"),
            (Refusal::Blocked, "blocked"),
            (Refusal::Full, "full"),
        ] {
            let told = told(Standing::Refused(refusal), Signed::Yes);

            assert_eq!(told["state"], "refused");
            assert_eq!(told["why"], code);
        }
    }
}
