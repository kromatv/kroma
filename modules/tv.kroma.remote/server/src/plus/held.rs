//! What is kept of the licence between two runs: the licence as it was last
//! read, and the pass, so a restarted server is back in the relay whether or
//! not the licence service answers.

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use kroma::prelude::*;
use kroma::serde_json::{self, Value};

use super::licence::Licence;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub(crate) struct Held {
    #[serde(flatten)]
    pub(crate) licence: Licence,
    pub(crate) relay: Option<Value>,
}

#[derive(Deserialize)]
struct Pass {
    exp: i64,
}

impl Held {
    /// What the relay is opened with, unless its pass is over at `now`.
    pub(crate) fn relay_at(self, now: i64) -> Option<Value> {
        self.relay
            .filter(|relay| pass_of(relay).is_some_and(|pass| now < pass.exp))
    }
}

fn pass_of(relay: &Value) -> Option<Pass> {
    let payload = relay["pass"].as_str()?.split('.').nth(1)?;
    serde_json::from_slice(&URL_SAFE_NO_PAD.decode(payload).ok()?).ok()
}

#[cfg(test)]
pub(super) mod tests {
    use kroma::serde_json::json;

    use super::*;

    const END: i64 = 1_800_000_000;

    pub(crate) fn relay_until(end: i64) -> Value {
        let payload = URL_SAFE_NO_PAD.encode(json!({ "exp": end }).to_string());
        json!({ "pass": format!("v1.{payload}.signature"), "zone": "relay.test", "relays": [] })
    }

    fn held(relay: &Value) -> Held {
        serde_json::from_value(json!({
            "plan": "plus-10",
            "standing": { "state": "active" },
            "accounts": {},
            "traffic": { "used": 5, "resetsAt": END },
            "renews": true,
            "isManaged": true,
            "relay": relay,
        }))
        .unwrap()
    }

    #[test]
    fn a_pass_opens_the_relay_until_its_end() {
        let relay = relay_until(END);

        assert_eq!(held(&relay).relay_at(END - 1), Some(relay.clone()));
        assert_eq!(held(&relay).relay_at(END), None);
    }

    #[test]
    fn what_holds_no_readable_pass_opens_nothing() {
        for relay in [json!(null), json!({ "pass": "v1" }), json!({ "pass": "v1.*.c" })] {
            assert_eq!(held(&relay).relay_at(0), None);
        }
    }
}
