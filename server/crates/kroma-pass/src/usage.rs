use anyhow::Result;
use serde::{Deserialize, Serialize};

use crate::{Identity, Purpose};

/// The bytes a relay sent out for one licence, both ways together, since its
/// last report.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Used {
    pub lic: String,
    pub bytes: u64,
}

/// What a relay carried since its last report. `batch` names the report, so
/// one sent twice is counted once.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Report {
    pub batch: String,
    pub ts: u64,
    pub usage: Vec<Used>,
}

/// The body of `POST /v1/relay/usage`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SignedReport {
    pub relay: String,
    pub payload: String,
    pub signature: String,
}

impl Report {
    /// Signs the report with the key of the relay named `relay`.
    pub fn signed(&self, relay: &str, key: &Identity) -> Result<SignedReport> {
        let payload = serde_json::to_string(self)?;
        Ok(SignedReport {
            relay: relay.to_owned(),
            signature: key.sign(Purpose::Usage, &[payload.as_bytes()]),
            payload,
        })
    }
}

/// What the licence service answers a report with: one entry for each licence
/// in it, which replaces the last one the relay had.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Limits {
    pub limits: Vec<Limit>,
}

/// How a licence may go on. `bps` is `None` for no limit.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Limit {
    pub lic: String,
    pub bps: Option<u64>,
    pub blocked: bool,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vectors::{identity, number, text};

    #[test]
    fn a_report_is_signed_as_the_licence_service_reads_it() {
        let report = Report {
            batch: text("/usage/batch"),
            ts: number("/usage/ts"),
            usage: vec![Used {
                lic: text("/pass/lic"),
                bytes: number("/usage/bytes"),
            }],
        };

        let signed = report.signed("de1", &identity("relay")).unwrap();

        assert_eq!(signed.relay, "de1");
        assert_eq!(signed.payload, text("/usage/payload"));
        assert_eq!(signed.signature, text("/usage/signature"));
    }

    #[test]
    fn the_answer_says_how_each_licence_may_go_on() {
        let answer = r#"{"limits":[
            {"lic":"lic_a","bps":4000000,"blocked":false},
            {"lic":"lic_b","bps":null,"blocked":true}
        ]}"#;

        let limits: Limits = serde_json::from_str(answer).unwrap();

        let read: Vec<_> = limits
            .limits
            .iter()
            .map(|limit| (limit.lic.as_str(), limit.bps, limit.blocked))
            .collect();
        assert_eq!(
            read,
            [("lic_a", Some(4_000_000), false), ("lic_b", None, true)]
        );
    }
}
