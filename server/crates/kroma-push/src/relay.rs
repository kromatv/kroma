//! The KROMA push relay: how a self-hosted server reaches a phone.
//!
//! The native transports in this crate need Apple's or Google's credentials,
//! which belong to whoever publishes the app — not a self-hosted server. So the
//! server sends a GRANT instead: an opaque capability the app registered here,
//! permission to notify one device and nothing else, unreadable even to the
//! server storing it. The relay holds the real credentials and does the signing.
//!
//! There is deliberately no authentication on this request: the server's source
//! is public, so any shipped secret would be too — the grant is the whole
//! authorisation. See `packages/push-relay/worker/grant.ts`.

use anyhow::Result;
use kroma_seal::SealKey;
use serde_json::{json, Value};

use crate::{sealed, PushRequest, Urgency};

// A constant rather than a setting: it is the same address for every KROMA
// server, and letting an operator point notifications at an arbitrary host
// would be a phishing route, not a feature.
pub const RELAY_URL: &str = "https://push.kroma.tv";

pub use crate::Alert;

/// The device a relayed notification is for.
#[derive(Clone, Copy)]
pub struct Device<'a> {
    pub grant: &'a str,
    /// What the device agreed to have its notifications sealed with. With one,
    /// the relay learns the notification's id and its urgency, and passes the
    /// rest on unread.
    pub seal_key: Option<&'a SealKey>,
}

/// Build the request that asks the relay to deliver `alert` to `device`.
pub fn build_request(
    device: Device<'_>,
    alert: &Alert<'_>,
    urgency: Urgency,
) -> Result<PushRequest> {
    let mut notification = match device.seal_key {
        Some(key) => json!({ "id": alert.id, "sealed": sealed::seal(key, notification(alert))? }),
        None => notification(alert),
    };
    notification["urgency"] = json!(urgency.as_str());
    post(device.grant, &notification)
}

fn notification(alert: &Alert<'_>) -> Value {
    let mut notification = json!({
        "id": alert.id,
        "title": alert.title,
        "body": alert.body,
    });
    if let Some(key) = alert.collapse_key {
        notification["collapseKey"] = json!(key);
    }
    if let Some((kind, id)) = alert.subject {
        notification["subject"] = json!({ "kind": kind, "id": id });
    }
    if let Some(link) = alert.link {
        notification["link"] = json!(link);
    }
    if let Some(image) = alert.image_url {
        notification["imageUrl"] = json!(image);
    }
    if let Some(category) = alert.category {
        notification["category"] = json!(category);
    }
    if let Some(thread) = alert.thread_id {
        notification["threadId"] = json!(thread);
    }
    if !alert.actions.is_empty() {
        notification["actions"] = actions(alert);
    }
    notification
}

fn actions(alert: &Alert<'_>) -> Value {
    alert
        .actions
        .iter()
        .map(|(id, method, href)| json!({ "id": id, "method": method, "href": href }))
        .collect()
}

fn post(grant: &str, notification: &Value) -> Result<PushRequest> {
    if grant.trim().is_empty() {
        anyhow::bail!("relay grant is empty");
    }
    Ok(PushRequest {
        url: format!("{RELAY_URL}/v1/push"),
        headers: vec![("content-type".into(), "application/json".into())],
        body: json!({ "grant": grant, "notification": notification })
            .to_string()
            .into_bytes(),
        http2: false,
    })
}

/// Whether a relay response means this grant will never work again.
///
/// The relay speaks the same 410 that Apple and Google do when a device is gone,
/// so eviction reads identically whichever transport a row uses. A 401 joins it:
/// the grant expired or the relay rotated its sealing key, and no amount of
/// retrying will revive it — the app must register a fresh one.
///
/// Everything else — 429, 502, 503 — is transient and must NOT cost the reader
/// their registration.
pub fn is_gone(status: u16) -> bool {
    matches!(status, 410 | 401)
}

#[cfg(test)]
mod tests {
    use super::*;

    const NO_ACTIONS: [(String, String, String); 0] = [];
    const PHONE: Device<'static> = Device {
        grant: "v1.SEALED",
        seal_key: None,
    };

    fn alert<'a>() -> Alert<'a> {
        Alert {
            id: "n1",
            title: "Ready to watch",
            body: "Dune is now in your library.",
            subject: Some(("movie", "ab12")),
            collapse_key: Some("media.added:movie:ab12"),
            link: Some("/movie/ab12"),
            image_url: Some("https://img/p.jpg"),
            category: Some("media_available"),
            thread_id: Some("requests"),
            actions: &NO_ACTIONS,
        }
    }

    fn body_of(request: &PushRequest) -> serde_json::Value {
        serde_json::from_slice(&request.body).unwrap()
    }

    #[test]
    fn the_request_carries_the_grant_and_the_structure() {
        let request = build_request(PHONE, &alert(), Urgency::High).unwrap();
        assert_eq!(request.url, "https://push.kroma.tv/v1/push");

        let body = body_of(&request);
        assert_eq!(body["grant"], "v1.SEALED");
        assert_eq!(body["notification"]["title"], "Ready to watch");
        assert_eq!(body["notification"]["link"], "/movie/ab12");
        assert_eq!(body["notification"]["imageUrl"], "https://img/p.jpg");
        assert_eq!(body["notification"]["category"], "media_available");
        assert_eq!(body["notification"]["threadId"], "requests");
        assert_eq!(body["notification"]["urgency"], "high");
    }

    #[test]
    fn no_device_token_and_no_credential_ever_leave_the_server() {
        // The whole point: this request contains a capability and a message, and
        // nothing that could reach Apple or Google on its own.
        let request = build_request(PHONE, &alert(), Urgency::High).unwrap();
        let wire = String::from_utf8(request.body.clone()).unwrap();
        assert!(!wire.contains("apns-topic"));
        assert!(!wire.contains("BEGIN PRIVATE KEY"));
        // …and no bearer token is attached, because there is nothing to prove.
        assert!(!request
            .headers
            .iter()
            .any(|(name, _)| name.eq_ignore_ascii_case("authorization")));
    }

    #[test]
    fn optional_fields_are_omitted_rather_than_sent_null() {
        let bare = Alert {
            id: "n1",
            title: "Hello",
            body: "",
            subject: None,
            collapse_key: None,
            link: None,
            image_url: None,
            category: None,
            thread_id: None,
            actions: &NO_ACTIONS,
        };
        let body = body_of(&build_request(PHONE, &bare, Urgency::Low).unwrap());
        let notification = &body["notification"];
        for absent in ["link", "imageUrl", "category", "threadId", "actions"] {
            assert!(
                notification.get(absent).is_none(),
                "{absent} should be omitted"
            );
        }
        assert_eq!(notification["urgency"], "low");
    }

    #[test]
    fn actions_travel_as_objects() {
        let actions = [(
            "approve".to_string(),
            "POST".to_string(),
            "/api/r1/approve".to_string(),
        )];
        let with = Alert {
            actions: &actions,
            ..alert()
        };
        let body = body_of(&build_request(PHONE, &with, Urgency::High).unwrap());
        assert_eq!(body["notification"]["actions"][0]["id"], "approve");
        assert_eq!(body["notification"]["actions"][0]["method"], "POST");
        assert_eq!(
            body["notification"]["actions"][0]["href"],
            "/api/r1/approve"
        );
    }

    #[test]
    fn a_sealed_request_tells_the_relay_an_id_an_urgency_and_nothing_else() {
        use kroma_seal::testing::{open, Client};
        let agreed =
            kroma_seal::agree(&Client::default().offer(), kroma_seal::Channel::Push).unwrap();
        let phone = Device {
            seal_key: Some(&agreed.key),
            ..PHONE
        };

        let request = build_request(phone, &alert(), Urgency::High).unwrap();

        let body = body_of(&request);
        let sealed = body["notification"]["sealed"].as_str().unwrap();
        assert_eq!(
            body,
            json!({
                "grant": "v1.SEALED",
                "notification": { "id": "n1", "sealed": sealed, "urgency": "high" },
            })
        );
        let opened: Value = serde_json::from_str(&open(&agreed.key, sealed).unwrap()).unwrap();
        assert_eq!(opened, notification(&alert()));
    }

    #[test]
    fn an_empty_grant_is_refused_rather_than_sent() {
        let nobody = Device {
            grant: "   ",
            ..PHONE
        };
        assert!(build_request(nobody, &alert(), Urgency::High).is_err());
    }

    #[test]
    fn only_the_permanent_statuses_evict() {
        // 410: the device is gone. 401: the grant is expired or was sealed with
        // a key the relay no longer holds.
        assert!(is_gone(410));
        assert!(is_gone(401));
        // A busy or broken relay must never cost someone their registration.
        for transient in [429, 500, 502, 503, 504, 400] {
            assert!(!is_gone(transient), "{transient} should not evict");
        }
    }
}
