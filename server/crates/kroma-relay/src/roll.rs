//! The servers connected right now, and the connections each one keeps waiting.

use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError, Weak};
use std::time::Duration;

use bytes::Bytes;
use kroma_tunnel::{Refusal, ServerName};
use tokio::net::TcpStream;
use tokio::sync::{oneshot, Notify, OwnedSemaphorePermit, Semaphore};
use tokio::time::{sleep_until, Instant};

use crate::crowd::Place;

const MOST_WAITING: usize = 32;
const PATIENCE: Duration = Duration::from_secs(5);

/// Somebody who asked for a server, with what they already said.
#[derive(Debug)]
pub(crate) struct Visitor {
    pub(crate) stream: TcpStream,
    pub(crate) from: SocketAddr,
    pub(crate) first: Bytes,
    pub(crate) _place: Place,
    pub(crate) room: Option<OwnedSemaphorePermit>,
}

/// One server, for as long as it has a connection here.
pub(crate) struct Server {
    waiting: Mutex<Vec<oneshot::Sender<Box<Visitor>>>>,
    arrived: Notify,
    room: Arc<Semaphore>,
}

impl Server {
    /// A server that `most` visitors may be with at once.
    fn with_room_for(most: usize) -> Self {
        Self {
            waiting: Mutex::default(),
            arrived: Notify::new(),
            room: Arc::new(Semaphore::new(most)),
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
            visitor.room = self.room.clone().try_acquire_owned().ok();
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

pub(crate) struct Roll {
    servers: Mutex<HashMap<ServerName, Weak<Server>>>,
    most_visitors: usize,
}

impl Roll {
    pub(crate) fn new(most_visitors: usize) -> Self {
        Self {
            servers: Mutex::default(),
            most_visitors,
        }
    }

    /// The server called `name`, new here when none of its connections is open.
    pub(crate) fn enter(&self, name: ServerName) -> Arc<Server> {
        let mut servers = held(&self.servers);
        let known = servers.get(&name).and_then(Weak::upgrade);
        known.unwrap_or_else(|| {
            let server = Arc::new(Server::with_room_for(self.most_visitors));
            servers.insert(name, Arc::downgrade(&server));
            server
        })
    }

    pub(crate) fn find(&self, name: &ServerName) -> Option<Arc<Server>> {
        held(&self.servers).get(name).and_then(Weak::upgrade)
    }

    pub(crate) fn forget_the_gone(&self) {
        held(&self.servers).retain(|_, server| server.strong_count() > 0);
    }
}

fn held<T>(lock: &Mutex<T>) -> MutexGuard<'_, T> {
    lock.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests;
