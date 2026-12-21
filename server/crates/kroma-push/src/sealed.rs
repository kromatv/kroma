//! A push only its device can read: the notification sealed with the key the
//! device and this server agreed on, and cut to what a push may carry.

use anyhow::{bail, Result};
use kroma_seal::SealKey;
use serde_json::{json, Value};

// Apple, Google and the browsers' push services each cap a message near 4 KiB.
// Sealing grows JSON by a third, and this much leaves room for the relay's own
// fields around it.
const MAX_JSON: usize = 2816;

// What a notification can lose and still say what happened, first to go first.
const SPARE: [&str; 3] = ["data", "actor", "imageUrl"];

const ELLIPSIS: &str = "…";

/// `notification` as sealed text. One too long for a push loses its spare
/// fields and then the end of its body; one still too long is an error, never
/// sent another way.
pub fn seal(key: &SealKey, notification: Value) -> Result<String> {
    key.seal(&fit(notification)?)
}

/// The Web Push body that carries [`seal`]'s text to a service worker.
pub fn web_payload(key: &SealKey, notification: Value) -> Result<Vec<u8>> {
    Ok(json!({ "sealed": seal(key, notification)? })
        .to_string()
        .into_bytes())
}

fn fit(mut notification: Value) -> Result<String> {
    for field in SPARE {
        if excess(&notification) == 0 {
            break;
        }
        if let Some(fields) = notification.as_object_mut() {
            fields.remove(field);
        }
    }
    let excess_left = excess(&notification);
    if excess_left > 0 {
        shorten_body(&mut notification, excess_left);
    }
    match excess(&notification) {
        0 => Ok(notification.to_string()),
        over => bail!("the notification is {over} bytes too long to seal into a push"),
    }
}

fn excess(notification: &Value) -> usize {
    notification.to_string().len().saturating_sub(MAX_JSON)
}

fn shorten_body(notification: &mut Value, excess: usize) {
    let body = notification["body"].as_str().unwrap_or_default();
    let shorter = match body.len().checked_sub(excess + ELLIPSIS.len()) {
        Some(room) => format!("{}{ELLIPSIS}", &body[..body.floor_char_boundary(room)]),
        None => String::new(),
    };
    notification["body"] = json!(shorter);
}

#[cfg(test)]
mod tests {
    use super::*;
    use kroma_seal::testing::{open, Client};
    use kroma_seal::{agree, sealed_len, Channel};

    fn key() -> SealKey {
        agree(&Client::default().offer(), Channel::Push).unwrap().key
    }

    fn sealed_and_opened(notification: Value) -> Value {
        let key = key();
        let sealed = seal(&key, notification).unwrap();
        serde_json::from_str(&open(&key, &sealed).unwrap()).unwrap()
    }

    #[test]
    fn a_notification_that_fits_arrives_whole() {
        let notification = json!({
            "title": "Dune", "body": "Ready to watch", "imageUrl": "/p.jpg",
            "actor": { "name": "Ana" }, "data": { "season": 2 },
        });

        assert_eq!(sealed_and_opened(notification.clone()), notification);
    }

    #[test]
    fn one_too_long_loses_its_spare_fields_before_its_words() {
        let notification = json!({
            "body": "Ready to watch", "imageUrl": "/p.jpg",
            "actor": "a".repeat(MAX_JSON), "data": { "season": 2 },
        });

        let opened = sealed_and_opened(notification);

        assert_eq!(opened, json!({ "body": "Ready to watch", "imageUrl": "/p.jpg" }));
    }

    #[test]
    fn a_body_too_long_is_cut_between_two_characters() {
        let opened = sealed_and_opened(json!({ "title": "Dune", "body": "影".repeat(1024) }));

        let body = opened["body"].as_str().unwrap();
        assert_eq!(opened["title"], "Dune");
        assert!(body.ends_with("影…"), "{body}");
        assert!(opened.to_string().len() > MAX_JSON - 4);
    }

    #[test]
    fn a_body_one_byte_too_long_is_cut_rather_than_refused() {
        let around = json!({ "body": "" }).to_string().len();

        let opened = sealed_and_opened(json!({ "body": "b".repeat(MAX_JSON - around + 1) }));

        assert_eq!(opened.to_string().len(), MAX_JSON);
    }

    #[test]
    fn a_body_that_leaves_no_room_for_itself_goes() {
        let title = "t".repeat(MAX_JSON - 24);

        let opened = sealed_and_opened(json!({ "body": "Ready", "title": title }));

        assert_eq!(opened, json!({ "body": "", "title": title }));
    }

    #[test]
    fn what_still_does_not_fit_is_an_error() {
        let refused = seal(&key(), json!({ "title": "t".repeat(MAX_JSON) }));

        assert!(refused.is_err());
    }

    #[test]
    fn the_longest_web_payload_fits_one_push_record() {
        let payload = web_payload(&key(), json!({ "body": "b".repeat(8_000) })).unwrap();

        assert!(payload.len() <= crate::webpush::MAX_PAYLOAD, "{}", payload.len());
        assert!(payload.len() > sealed_len(MAX_JSON));
    }
}
