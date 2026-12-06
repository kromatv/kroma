//! Real-time event bus.
//!
//! Fans server events out to every WebSocket client (`GET /api/events`); a no-op with no subscribers.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

use serde::Serialize;
use tokio::sync::broadcast;

mod server_event;

pub use server_event::{ServerEvent, is_core_topic};

/// Who an event is for. Most of the bus is server-wide activity every
/// signed-in client may see; a notification names its recipient instead, so it
/// is addressed and the socket pump drops it for everyone else. A request the
/// server sends one socket names that socket. What only modules may hear
/// reaches no socket at all.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Audience {
    Everyone,
    User(std::sync::Arc<str>),
    Socket(u64),
    Modules,
}

/// One bus message: the pre-serialized event plus who may see it. The payload
/// is deliberately unreachable without naming a viewer via [`Self::payload_for`],
/// so the routing decision can't be skipped by accident.
#[derive(Clone, Debug)]
pub struct Envelope {
    audience: Audience,
    json: std::sync::Arc<str>,
}

impl Envelope {
    /// The JSON to forward to a socket authenticated as `viewer`, or `None` when
    /// this event is addressed to somebody else.
    pub fn payload_for(&self, viewer: &str) -> Option<&str> {
        self.visible_to(viewer).then(|| &*self.json)
    }

    /// [`Self::payload_for`], for the socket numbered `connection`, which also
    /// receives what is addressed to it alone.
    pub fn payload_for_socket(&self, viewer: &str, connection: u64) -> Option<&str> {
        (self.audience == Audience::Socket(connection) || self.visible_to(viewer))
            .then(|| &*self.json)
    }

    /// Whether a socket authenticated as `viewer` may receive this event.
    pub fn visible_to(&self, viewer: &str) -> bool {
        match &self.audience {
            Audience::Everyone => true,
            Audience::User(id) => &**id == viewer,
            Audience::Socket(_) | Audience::Modules => false,
        }
    }

    /// The JSON to deliver to the modules that take its topic, or `None` when
    /// the event is addressed to one person or one socket.
    pub fn payload_for_modules(&self) -> Option<&str> {
        matches!(self.audience, Audience::Everyone | Audience::Modules).then(|| &*self.json)
    }

    /// The raw payload, for subscribers that are not sockets (the pipeline
    /// dispatcher) and for tests. Named so that reaching past the audience check
    /// is a deliberate act rather than a slip.
    pub fn payload_unrouted(&self) -> &str {
        &self.json
    }
}

/// Cheap-to-clone handle to the broadcast channel. The channel carries the
/// event pre-serialized as JSON (`Arc<str>`): one `serde_json::to_string` at
/// publish time instead of one per subscriber per message, and a zero-cost
/// no-op (not even serialization) while nobody is connected.
#[derive(Clone)]
pub struct Bus {
    tx: broadcast::Sender<Envelope>,
    catalog: Arc<AtomicU64>,
}

impl Bus {
    pub fn new() -> Self {
        // Capacity bounds how far a slow client can lag before it drops events.
        let (tx, _rx) = broadcast::channel(512);
        Self {
            tx,
            catalog: Arc::default(),
        }
    }

    /// Fan an event out to all subscribers. No-op when there are none, except
    /// that a catalogue change is always counted in [`Self::catalog_version`].
    pub fn publish(&self, event: ServerEvent) {
        if event.changes_catalog() {
            self.catalog.fetch_add(1, Ordering::Release);
        }
        self.send(Audience::Everyone, &event);
    }

    /// How many catalogue changes ([`ServerEvent::changes_catalog`]) have been
    /// published, whether or not anyone was listening. Two equal readings mean
    /// none was published in between.
    pub fn catalog_version(&self) -> u64 {
        self.catalog.load(Ordering::Acquire)
    }

    /// Fan an event out to one user's sockets only. Used for notifications, whose
    /// content is personal; every other connected client drops it in `ws.rs`.
    pub fn publish_to(&self, user_id: &str, event: ServerEvent) {
        self.send(Audience::User(user_id.into()), &event);
    }

    /// Send an event down the one socket numbered `connection`, and to no one
    /// else: a request that carries what only that client may read.
    pub fn publish_to_socket(&self, connection: u64, event: ServerEvent) {
        self.send(Audience::Socket(connection), &event);
    }

    /// Fan a pre-shaped module event out (already a `{ "type": ..., ... }` object).
    /// The generic path modules reach through `HostCtx::publish(Event)`, so the bus
    /// carries module events without the core naming their types.
    pub fn publish_value(&self, value: serde_json::Value) {
        self.send(Audience::Everyone, &value);
    }

    /// [`Self::publish_value`], addressed to one user. The notification service
    /// reaches this through `HostCtx::publish_to`.
    pub fn publish_value_to(&self, user_id: &str, value: serde_json::Value) {
        self.send(Audience::User(user_id.into()), &value);
    }

    /// Fan an event out to the modules that take its topic, and to no client.
    pub fn publish_to_modules<T: Serialize>(&self, event: &T) {
        self.send(Audience::Modules, event);
    }

    fn send<T: Serialize>(&self, audience: Audience, payload: &T) {
        if self.tx.receiver_count() == 0 {
            return;
        }
        if let Ok(json) = serde_json::to_string(payload) {
            let _ = self.tx.send(Envelope {
                audience,
                json: json.into(),
            });
        }
    }

    pub fn subscribe(&self) -> broadcast::Receiver<Envelope> {
        self.tx.subscribe()
    }
}

impl Default for Bus {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(id: &str) -> ServerEvent {
        ServerEvent::ItemUpdated { id: id.to_string() }
    }

    #[test]
    fn broadcast_events_reach_every_subscriber() {
        let bus = Bus::new();
        let mut a = bus.subscribe();
        let mut b = bus.subscribe();
        bus.publish(item("x"));
        for rx in [&mut a, &mut b] {
            let env = rx.try_recv().expect("published to all subscribers");
            assert!(env.visible_to("alice"));
            assert!(env.visible_to("bob"));
        }
    }

    #[test]
    fn addressed_events_are_visible_only_to_their_user() {
        let bus = Bus::new();
        let mut rx = bus.subscribe();
        bus.publish_to("alice", item("x"));
        let env = rx.try_recv().expect("published");
        // Every socket still RECEIVES it (one broadcast channel), but only
        // alice's pump is allowed to forward it.
        assert!(env.visible_to("alice"));
        assert!(!env.visible_to("bob"));
        assert_eq!(env.audience, Audience::User("alice".into()));
    }

    #[test]
    fn the_payload_is_reachable_for_its_viewer_only() {
        let bus = Bus::new();
        let mut rx = bus.subscribe();
        bus.publish(item("abc"));
        let env = rx.try_recv().expect("published");
        assert!(
            env.payload_unrouted().contains("item.updated"),
            "{}",
            env.payload_unrouted()
        );
        assert!(env.payload_unrouted().contains("abc"));
    }

    #[test]
    fn a_catalogue_change_is_counted_with_nobody_listening() {
        let bus = Bus::new();
        let before = bus.catalog_version();

        bus.publish(ServerEvent::LibraryUpdated);

        assert_eq!(bus.catalog_version(), before + 1);
    }

    #[test]
    fn playback_activity_is_not_a_catalogue_change() {
        let bus = Bus::new();
        let before = bus.catalog_version();

        bus.publish(ServerEvent::PlaybackUpdated { count: 1 });
        bus.publish(ServerEvent::EnrichProgress { done: 1, total: 2 });

        assert_eq!(bus.catalog_version(), before);
    }

    #[test]
    fn a_clone_of_the_bus_counts_into_the_same_version() {
        let bus = Bus::new();
        let handle = bus.clone();

        handle.publish(item("x"));

        assert_eq!(bus.catalog_version(), 1);
    }

    #[test]
    fn what_only_modules_hear_reaches_no_client() {
        let bus = Bus::new();
        let mut rx = bus.subscribe();

        bus.publish_to_modules(&serde_json::json!({ "type": "viewing.started" }));

        let env = rx.try_recv().expect("published");
        assert!(!env.visible_to("alice"));
        assert!(env.payload_for("alice").is_none());
        assert_eq!(
            env.payload_for_modules(),
            Some(r#"{"type":"viewing.started"}"#)
        );
    }

    #[test]
    fn an_event_for_one_socket_reaches_that_socket_and_no_module() {
        let bus = Bus::new();
        let mut rx = bus.subscribe();

        bus.publish_to_socket(7, item("x"));

        let env = rx.try_recv().expect("published");
        assert!(env.payload_for_socket("alice", 7).is_some());
        assert!(env.payload_for_socket("alice", 8).is_none());
        assert!(env.payload_for("alice").is_none());
        assert!(env.payload_for_modules().is_none());
    }

    #[test]
    fn modules_hear_broadcasts_but_not_what_is_addressed_to_one_person() {
        let bus = Bus::new();
        let mut rx = bus.subscribe();

        bus.publish(item("x"));
        bus.publish_to("alice", item("y"));

        let broadcast = rx.try_recv().expect("broadcast");
        let addressed = rx.try_recv().expect("addressed");
        assert!(broadcast.payload_for_modules().is_some());
        assert!(addressed.payload_for_modules().is_none());
    }

    #[test]
    fn publishing_without_subscribers_is_a_noop() {
        let bus = Bus::new();
        bus.publish(item("x"));
        bus.publish_to("alice", item("x"));
        // Subscribing afterwards sees nothing: nothing was ever serialized.
        let mut rx = bus.subscribe();
        assert!(rx.try_recv().is_err());
    }
}
