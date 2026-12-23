use std::sync::{PoisonError, RwLock};

use kroma_tunnel::{Refusal, Standing};
use serde::Serialize;

/// The certificate of a name this server is reached by.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub enum Signed {
    /// None was asked for yet.
    #[default]
    NotYet,
    Yes,
    /// The last try failed, for this reason.
    No(String),
}

impl Signed {
    fn why(self) -> Option<String> {
        match self {
            Self::No(why) => Some(why),
            Self::NotYet | Self::Yes => None,
        }
    }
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
    /// The relay said no.
    Refused {
        address: String,
        why: Refusal,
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

/// The domain its owner attached to this server, which answers there once a
/// visitor can check the certificate.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Domain {
    pub address: String,
    pub signed: bool,
    /// Why the last try for a certificate failed.
    pub why: Option<String>,
}

impl Domain {
    pub fn new(host: &str, signed: Signed) -> Self {
        Self {
            address: format!("https://{host}"),
            signed: signed == Signed::Yes,
            why: signed.why(),
        }
    }
}

#[derive(Debug, Default)]
struct Seen {
    host: Option<String>,
    standing: Standing,
    signed: Signed,
    domain: Option<Domain>,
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

    /// This server answers at `domain` too, or at none.
    pub fn attached(&self, domain: Option<Domain>) {
        let mut seen = self.0.write().unwrap_or_else(PoisonError::into_inner);
        seen.domain = domain;
    }

    pub fn domain(&self) -> Option<Domain> {
        let seen = self.0.read().unwrap_or_else(PoisonError::into_inner);
        seen.domain.clone()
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
                why: *refusal,
            },
            Standing::Unreachable(why) => RelayRoute::Unreachable {
                address,
                why: why.clone(),
            },
            Standing::Open if seen.signed == Signed::Yes => RelayRoute::Connected { address },
            Standing::Open => RelayRoute::Unsigned {
                address,
                why: seen.signed.clone().why(),
            },
        }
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
    fn a_domain_is_told_with_its_certificate_and_forgotten_when_it_goes() {
        let relay = Relay::default();
        let attached = |signed| {
            relay.attached(Some(Domain::new("films.example.ch", signed)));
            serde_json::to_value(relay.domain()).unwrap()
        };
        let told = |signed: bool, why: Option<&str>| {
            json!({ "address": "https://films.example.ch", "signed": signed, "why": why })
        };

        assert_eq!(relay.domain(), None);
        assert_eq!(attached(Signed::NotYet), told(false, None));
        assert_eq!(attached(Signed::No("later".into())), told(false, Some("later")));
        assert_eq!(attached(Signed::Yes), told(true, None));
        relay.attached(None);
        assert_eq!(relay.domain(), None);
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
