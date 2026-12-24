//! The servers connected right now, and the connections each one keeps waiting.

use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError, Weak};
use std::time::Duration;

use bytes::Bytes;
use kroma_tunnel::Refusal;
use tokio::net::TcpStream;
use tokio::sync::{oneshot, Notify};
use tokio::time::{sleep_until, Instant};

use crate::crowd::{Crowd, Place};

const MOST_WAITING: usize = 32;
const PATIENCE: Duration = Duration::from_secs(5);

/// Somebody who asked for a server, with what they already said.
#[derive(Debug)]
pub(crate) struct Visitor {
    pub(crate) stream: TcpStream,
    pub(crate) from: SocketAddr,
    pub(crate) first: Bytes,
    pub(crate) place: Place,
    pub(crate) room: Option<Place>,
}

impl Visitor {
    /// Done once a place of theirs has gone to somebody else.
    pub(crate) async fn given_away(&self) {
        let room = async {
            self.room.as_ref()?.given_away().await;
            Some(())
        };
        tokio::select! {
            () = self.place.given_away() => {}
            Some(()) = room => {}
        }
    }
}

/// One server, for as long as it has a connection here.
pub(crate) struct Server {
    waiting: Mutex<Vec<oneshot::Sender<Box<Visitor>>>>,
    arrived: Notify,
    room: Arc<Crowd>,
}

impl Server {
    /// A server that `most` visitors may be with at once, `most_each` of them from one address.
    fn with_room_for(most: usize, most_each: usize) -> Self {
        Self {
            waiting: Mutex::default(),
            arrived: Notify::new(),
            room: Crowd::new(most, most_each),
        }
    }

    /// Keeps a connection waiting: the visitor it is for comes through the
    /// receiver.
    pub(crate) fn wait(&self) -> Result<oneshot::Receiver<Box<Visitor>>, Refusal> {
        let (seat, visitor) = oneshot::channel();
        let mut waiting = held(&self.waiting);
        waiting.retain(|seat| !seat.is_closed());
        if waiting.len() >= MOST_WAITING {
            return Err(Refusal::Full);
        }
        waiting.push(seat);
        self.arrived.notify_one();
        Ok(visitor)
    }

    /// Gives `visitor` to the connection that came last, the one most likely to
    /// still be there, or to the next one to come. Hands them back when none
    /// does in time, or when this server has all the visitors it may have.
    pub(crate) async fn hand(&self, mut visitor: Box<Visitor>) -> Result<(), Box<Visitor>> {
        let too_late = Instant::now() + PATIENCE;
        if visitor.room.is_none() {
            visitor.room = self.room.admit(visitor.from.ip());
        }
        if visitor.room.is_none() {
            return Err(visitor);
        }
        loop {
            visitor = match self.seat(visitor) {
                Ok(()) => return Ok(()),
                Err(visitor) => visitor,
            };
            tokio::select! {
                () = self.arrived.notified() => {}
                () = sleep_until(too_late) => return Err(visitor),
            }
        }
    }

    fn seat(&self, mut visitor: Box<Visitor>) -> Result<(), Box<Visitor>> {
        let mut waiting = held(&self.waiting);
        while let Some(seat) = waiting.pop() {
            visitor = match seat.send(visitor) {
                Ok(()) => return Ok(()),
                Err(visitor) => visitor,
            };
        }
        Err(visitor)
    }
}

/// Who answers to a host, by the pass that said so.
struct Known {
    server: Weak<Server>,
    since: u64,
}

impl Known {
    fn is_here(&self) -> bool {
        self.server.strong_count() > 0
    }

    fn is_newer_than(&self, since: u64) -> bool {
        self.is_here() && self.since > since
    }
}

pub(crate) struct Roll {
    servers: Mutex<HashMap<String, Known>>,
    arrived: Notify,
    most_visitors: usize,
    most_each_visitor: usize,
}

impl Roll {
    pub(crate) fn new(most_visitors: usize, most_each_visitor: usize) -> Self {
        Self {
            servers: Mutex::default(),
            arrived: Notify::new(),
            most_visitors,
            most_each_visitor,
        }
    }

    /// The server whose key gives it the host `own`, new here when none of its
    /// connections is open. It answers to `others` too, unless a pass made after
    /// `since` gave one of them to somebody else.
    pub(crate) fn enter(&self, own: String, (others, since): (&[String], u64)) -> Arc<Server> {
        let mut servers = held(&self.servers);
        let known = servers.get(&own).and_then(|known| known.server.upgrade());
        let make = || Server::with_room_for(self.most_visitors, self.most_each_visitor);
        let server = known.unwrap_or_else(|| Arc::new(make()));
        let answers = || Known {
            server: Arc::downgrade(&server),
            since,
        };
        servers.insert(own, answers());
        for host in others {
            if !servers
                .get(host)
                .is_some_and(|known| known.is_newer_than(since))
            {
                servers.insert(host.clone(), answers());
            }
        }
        self.arrived.notify_waiters();
        server
    }

    pub(crate) fn find(&self, host: &str) -> Option<Arc<Server>> {
        held(&self.servers).get(host)?.server.upgrade()
    }

    /// The server that answers to `host`, as soon as it is here, `None` when it
    /// does not come in time.
    pub(crate) async fn awaited(&self, host: &str) -> Option<Arc<Server>> {
        let too_late = Instant::now() + PATIENCE;
        loop {
            let arrival = self.arrived.notified();
            if let Some(server) = self.find(host) {
                return Some(server);
            }
            tokio::select! {
                () = arrival => {}
                () = sleep_until(too_late) => return None,
            }
        }
    }

    pub(crate) fn forget_the_gone(&self) {
        held(&self.servers).retain(|_, known| known.is_here());
    }
}

fn held<T>(lock: &Mutex<T>) -> MutexGuard<'_, T> {
    lock.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests;
