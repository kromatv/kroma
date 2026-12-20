//! Settling notifications: what a producer says once the subject they ask
//! about no longer needs anyone.

use serde::{Deserialize, Serialize};

use super::event::NotificationEvent;
use super::subject::NotificationSubject;

/// The notifications about `subject` raised by `event` that no longer ask
/// anything. Every holder's by default; with `user`, only that reader's, as
/// when they answered somewhere else. `by` names who settled it, when a person
/// did. Also the body a module posts to the host's callback API.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationSettle {
    pub subject: NotificationSubject,
    pub event: NotificationEvent,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub by: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub user: Option<String>,
}

impl NotificationSettle {
    /// Every holder's notifications about `subject` raised by `event`, settled
    /// `by` an account when a person did it.
    pub fn every(subject: NotificationSubject, event: NotificationEvent, by: Option<&str>) -> Self {
        Self {
            subject,
            event,
            by: by.map(str::to_string),
            user: None,
        }
    }

    /// Only `user`'s notifications, settled by `user`, as when they answered on
    /// another device.
    pub fn of(user: &str, subject: NotificationSubject, event: NotificationEvent) -> Self {
        Self {
            user: Some(user.to_string()),
            ..Self::every(subject, event, Some(user))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_settle_from_a_module_built_before_one_reader_could_be_named_reaches_everyone() {
        let raw = r#"{"subject":{"kind":"tv.acme.rooms/room","id":"r1"},"event":"custom","by":"ana"}"#;

        let settle: NotificationSettle = serde_json::from_str(raw).unwrap();

        assert_eq!(settle.user, None);
        assert_eq!(settle.by.as_deref(), Some("ana"));
    }

    #[test]
    fn one_readers_settle_crosses_the_wire_with_their_id() {
        let settle = NotificationSettle::of(
            "bo",
            NotificationSubject::new("tv.acme.rooms/room", "r1"),
            NotificationEvent::Custom,
        );

        let json = serde_json::to_value(&settle).unwrap();

        assert_eq!(json["user"], "bo");
        assert_eq!(json["by"], "bo");
        assert_eq!(json["event"], "custom");
    }
}
