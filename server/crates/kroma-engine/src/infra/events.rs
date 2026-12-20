//! Real-time event bus.
//!
//! Fans server events out to every WebSocket client (`GET /api/events`); a no-op with no subscribers.

use std::future::Future;
use std::sync::atomic::{AtomicI64, AtomicU64, Ordering};
use std::sync::Arc;

use serde::Serialize;
use tokio::sync::broadcast;

mod named_title;
mod server_event;

pub use named_title::{NamedTitle, TitleKind};
pub use server_event::{ServerEvent, is_core_topic};

/// Who an event is for. Most of the bus is server-wide activity every
/// signed-in client may see; a notification names its recipient instead, job
/// activity is for the accounts that run the server, and an event naming one
/// title is for the accounts that may see it. A request the server sends one
/// socket names that socket. What only modules may hear reaches no socket at
/// all.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Audience {
    Everyone,
    User(Arc<str>),
    Admins,
    Title(Arc<NamedTitle>),
    Socket(u64),
    Modules,
}

/// The account behind a socket, as the bus asks about it before handing it
/// an event.
pub trait Reader {
    fn id(&self) -> &str;

    fn connection(&self) -> u64;

    fn is_admin(&self) -> bool;

    fn sees(&self, title: &NamedTitle) -> impl Future<Output = bool> + Send;
}

/// One bus message: the pre-serialized event plus who may see it. The payload
/// is deliberately unreachable without naming a reader via [`Self::payload_for_reader`],
/// so the routing decision can't be skipped by accident.
#[derive(Clone, Debug)]
pub struct Envelope {
    audience: Audience,
    json: std::sync::Arc<str>,
}

impl Envelope {
    /// The JSON to forward to `reader`'s socket, or `None` when this event is
    /// not for its account.
    pub async fn payload_for_reader(&self, reader: &impl Reader) -> Option<&str> {
        let open = match &self.audience {
            Audience::Admins => reader.is_admin(),
            Audience::Title(title) => reader.sees(title).await,
            Audience::Socket(connection) => *connection == reader.connection(),
            _ => self.visible_to(reader.id()),
        };
        open.then(|| &*self.json)
    }

    /// The JSON an account known only by its id `viewer` may receive, or `None`
    /// when this event is addressed to somebody else or needs more than an id.
    pub fn payload_for(&self, viewer: &str) -> Option<&str> {
        self.visible_to(viewer).then(|| &*self.json)
    }

    /// Whether an account known only by its id may receive this event: what
    /// everyone hears and what is addressed to it.
    pub fn visible_to(&self, viewer: &str) -> bool {
        match &self.audience {
            Audience::Everyone => true,
            Audience::User(id) => &**id == viewer,
            Audience::Admins | Audience::Title(_) | Audience::Socket(_) | Audience::Modules => false,
        }
    }

    /// The JSON to deliver to the modules that take its topic, or `None` when
    /// the event is addressed to one person or one socket.
    pub fn payload_for_modules(&self) -> Option<&str> {
        (!matches!(self.audience, Audience::User(_) | Audience::Socket(_))).then(|| &*self.json)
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
    catalog_at_ms: Arc<AtomicI64>,
}

impl Bus {
    pub fn new() -> Self {
        // Capacity bounds how far a slow client can lag before it drops events.
        let (tx, _rx) = broadcast::channel(512);
        Self {
            tx,
            catalog: Arc::default(),
            catalog_at_ms: Arc::new(AtomicI64::new(i64::MIN)),
        }
    }

    /// Fan an event out to the subscribers its [`ServerEvent::audience`] admits.
    /// No-op when there are none, except that a catalogue change is always
    /// counted in [`Self::catalog_version`] and timed in
    /// [`Self::catalog_changed_at_ms`].
    pub fn publish(&self, event: ServerEvent) {
        if event.changes_catalog() {
            self.catalog.fetch_add(1, Ordering::Release);
            self.catalog_at_ms
                .store(kroma_primitives::now_ms(), Ordering::Release);
        }
        self.send(event.audience(), &event);
    }

    /// How many catalogue changes ([`ServerEvent::changes_catalog`]) have been
    /// published, whether or not anyone was listening. Two equal readings mean
    /// none was published in between.
    pub fn catalog_version(&self) -> u64 {
        self.catalog.load(Ordering::Acquire)
    }

    /// When the last catalogue change was published, in ms since the epoch, or
    /// `i64::MIN` before the first.
    pub fn catalog_changed_at_ms(&self) -> i64 {
        self.catalog_at_ms.load(Ordering::Acquire)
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
mod tests;
