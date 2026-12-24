//! The one port of the relay, for servers and visitors alike.

use std::future::Future;
use std::io;
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;

use kroma_pass::{Identity, PublicKey};
use kroma_tunnel::{tune, FIRST_BYTE};
use tokio::net::{TcpListener, TcpStream};
use tokio::time::error::Elapsed;
use tokio::time::{sleep, timeout, Instant};
use tokio_util::sync::CancellationToken;
use tokio_util::task::TaskTracker;

use crate::beside::Beside;
use crate::config::Config;
use crate::crowd::{Crowd, Place};
use crate::licence::Licences;
use crate::now;
use crate::roll::Roll;

/// How long somebody has to say who they are, or to take what they are told.
pub(crate) const MANNERS: Duration = Duration::from_secs(10);
/// How long a visitor has to say something of their own before their place goes back.
pub(crate) const FIRST_EXCHANGE: Duration = Duration::from_secs(10);
const TIDY_EVERY: Duration = Duration::from_secs(60);
const LAST_GREETINGS: Duration = Duration::from_millis(250);
const OUT_OF_SOCKETS: Duration = Duration::from_millis(100);

/// A relay: who it lets in, and who is here.
pub struct Relay {
    pub(crate) name: String,
    pub(crate) zone: String,
    pub(crate) issuers: Vec<PublicKey>,
    pub(crate) beside: Vec<Beside>,
    pub(crate) key: Identity,
    pub(crate) licences: Licences,
    pub(crate) roll: Roll,
    pub(crate) leaving: CancellationToken,
    pub(crate) opened: Instant,
    crowd: Arc<Crowd>,
}

impl Relay {
    pub fn new(config: &Config, key: Identity) -> Arc<Self> {
        Arc::new(Self {
            name: config.name.clone(),
            zone: config.zone.clone(),
            issuers: config.issuers.clone(),
            beside: config.beside.clone(),
            key,
            licences: Licences::default(),
            roll: Roll::new(config.most_visitors, config.most_each_visitor),
            leaving: CancellationToken::new(),
            opened: Instant::now(),
            crowd: Crowd::new(config.most, config.most_each),
        })
    }

    /// Takes connections until `stop`, then lets the ones that carry something
    /// finish, for `patience` at most. Servers are sent away at once, to
    /// connect to the relay that takes over.
    pub async fn serve(
        self: Arc<Self>,
        listener: TcpListener,
        (stop, patience): (impl Future<Output = ()>, Duration),
    ) {
        let open = TaskTracker::new();
        tokio::select! {
            () = self.take_in(&listener, &open) => {}
            () = self.stay_tidy() => {}
            () = stop => {}
        }
        drop(listener);
        sleep(LAST_GREETINGS).await;
        self.leaving.cancel();
        open.close();
        let _ = timeout(patience, open.wait()).await;
    }

    async fn stay_tidy(&self) {
        loop {
            sleep(TIDY_EVERY).await;
            self.licences.forget_the_gone(now());
            self.roll.forget_the_gone();
        }
    }

    async fn take_in(self: &Arc<Self>, listener: &TcpListener, open: &TaskTracker) {
        loop {
            let Ok((stream, from)) = listener.accept().await else {
                sleep(OUT_OF_SOCKETS).await;
                continue;
            };
            if let Some(place) = self.crowd.admit(from.ip()) {
                let relay = self.clone();
                let given_away = place.given_away();
                open.spawn(async move {
                    tokio::select! {
                        _ = relay.greet(stream, (from, place)) => {}
                        () = given_away => {}
                    }
                });
            }
        }
    }

    async fn greet(&self, stream: TcpStream, (from, place): (SocketAddr, Place)) -> io::Result<()> {
        tune(&stream)?;
        let mut first = [0];
        let said = timeout(MANNERS, stream.peek(&mut first))
            .await
            .map_err(late)??;
        match (said, first[0]) {
            (0, _) => Ok(()),
            (_, FIRST_BYTE) => self.server(stream, place).await,
            _ => self.visitor(stream, (from, place)).await,
        }
    }
}

pub(crate) fn late(_: Elapsed) -> io::Error {
    io::ErrorKind::TimedOut.into()
}
