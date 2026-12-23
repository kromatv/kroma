use anyhow::{ensure, Context, Result};
use serde::Deserialize;

use crate::{decode, PublicKey, Purpose};

const VERSION: &str = "v1";
const MAX_LEN: usize = 1024;
const CLOCK_SKEW_SECS: u64 = 300;

/// A server's right to use a relay for a day. `lic` is a random id and `bps`
/// the most bits a second the relay carries for it, `None` for no limit. `hosts`
/// are the names it is reached by besides the one its key gives it.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Pass {
    pub lic: String,
    pub srv: PublicKey,
    pub iat: u64,
    pub exp: u64,
    pub bps: Option<u64>,
    #[serde(default)]
    pub hosts: Vec<String>,
}

impl Pass {
    /// Reads a pass one of `issuers` signed and that holds at `now`, in unix
    /// seconds. It says who may connect, not who is connecting: ask for
    /// [`Pass::answers`] next.
    pub fn open(text: &str, issuers: &[PublicKey], now: u64) -> Result<Self> {
        ensure!(text.len() <= MAX_LEN, "the pass is too long");
        let (payload, signature) = parts(text).context("this is not a pass")?;
        let payload = decode(payload)?;
        let signed =
            |issuer: &PublicKey| issuer.verify(Purpose::Pass, &[&payload], signature).is_ok();
        ensure!(issuers.iter().any(signed), "the pass is not signed by us");

        let pass: Self = serde_json::from_slice(&payload).context("this is not a pass")?;
        ensure!(now < pass.exp, "the pass has expired");
        ensure!(
            pass.iat <= now + CLOCK_SKEW_SECS,
            "the pass comes from the future"
        );
        Ok(pass)
    }

    /// Whether the server this pass is for signed the `challenge` of the relay
    /// named `relay`.
    pub fn answers(&self, relay: &str, challenge: &[u8], signature: &str) -> Result<()> {
        self.srv
            .verify(Purpose::Relay, &[relay.as_bytes(), challenge], signature)
            .context("the server does not hold the key of its pass")
    }
}

fn parts(text: &str) -> Option<(&str, &str)> {
    text.strip_prefix(VERSION)?
        .strip_prefix('.')?
        .split_once('.')
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::encode;
    use crate::vectors::{identity, number, text};

    fn issuers() -> [PublicKey; 1] {
        [identity("issuer").public()]
    }

    fn signed(payload: &str) -> String {
        let signature = identity("issuer").sign(Purpose::Pass, &[payload.as_bytes()]);
        format!("{VERSION}.{}.{signature}", encode(payload))
    }

    #[test]
    fn a_pass_from_the_licence_service_opens() {
        let pass = Pass::open(&text("/pass/text"), &issuers(), number("/pass/iat")).unwrap();

        assert_eq!(pass.lic, text("/pass/lic"));
        assert_eq!(pass.srv, identity("server").public());
        assert_eq!(pass.exp, number("/pass/exp"));
        assert_eq!(pass.bps, Some(number("/pass/bps")));
        assert!(pass.hosts.is_empty());
    }

    #[test]
    fn a_pass_signed_by_any_key_we_accept_opens() {
        let accepted = [identity("server").public(), identity("issuer").public()];

        assert!(Pass::open(&text("/pass/text"), &accepted, number("/pass/iat")).is_ok());
        assert!(Pass::open(&text("/pass/text"), &accepted[..1], number("/pass/iat")).is_err());
        assert!(Pass::open(&text("/pass/text"), &[], number("/pass/iat")).is_err());
    }

    #[test]
    fn a_pass_holds_until_its_last_second() {
        let (iat, exp) = (number("/pass/iat"), number("/pass/exp"));
        let open = |now| Pass::open(&text("/pass/text"), &issuers(), now).is_ok();

        assert!(open(exp - 1));
        assert!(!open(exp));
        assert!(open(iat - CLOCK_SKEW_SECS));
        assert!(!open(iat - CLOCK_SKEW_SECS - 1));
    }

    #[test]
    fn a_licence_with_no_speed_limit_says_so() {
        let server = text("/server/public");
        let payload = format!(r#"{{"lic":"lic_a","srv":"{server}","iat":10,"exp":20,"bps":null}}"#);

        let pass = Pass::open(&signed(&payload), &issuers(), 15).unwrap();

        assert_eq!(pass.bps, None);
    }

    #[test]
    fn the_names_a_server_was_given_are_in_its_pass() {
        let server = text("/server/public");
        let payload = format!(
            r#"{{"lic":"lic_a","srv":"{server}","iat":10,"exp":20,"bps":null,"hosts":["max.relay.test"]}}"#
        );

        let pass = Pass::open(&signed(&payload), &issuers(), 15).unwrap();

        assert_eq!(pass.hosts, ["max.relay.test"]);
    }

    #[test]
    fn a_pass_somebody_changed_is_refused() {
        let good = text("/pass/text");
        let (payload, signature) = parts(&good).unwrap();
        let dearer = String::from_utf8(decode(payload).unwrap())
            .unwrap()
            .replace("lic_", "lic-");

        for refused in [
            String::new(),
            "v1".into(),
            format!("v2.{payload}.{signature}"),
            format!("v1.{payload}"),
            format!("v1.{signature}.{payload}"),
            format!("v1.{}.{signature}", encode(dearer)),
            format!("{good}{}", "A".repeat(MAX_LEN)),
            signed("{}"),
            signed("not json"),
        ] {
            assert!(
                Pass::open(&refused, &issuers(), number("/pass/iat")).is_err(),
                "{refused:.40}"
            );
        }
    }

    #[test]
    fn a_copied_pass_is_worth_nothing_without_the_servers_key() {
        let pass = Pass::open(&text("/pass/text"), &issuers(), number("/pass/iat")).unwrap();
        let relay = text("/challenge/relay");
        let challenge = decode(&text("/challenge/challenge")).unwrap();

        let answer = identity("server").answer(&relay, &challenge);
        let thief = identity("relay").answer(&relay, &challenge);

        assert_eq!(answer, text("/challenge/signature"));
        assert!(pass.answers(&relay, &challenge, &answer).is_ok());
        assert!(pass.answers(&relay, &challenge, &thief).is_err());
        assert!(pass.answers("us1", &challenge, &answer).is_err());
        assert!(pass.answers(&relay, b"another", &answer).is_err());
    }
}
