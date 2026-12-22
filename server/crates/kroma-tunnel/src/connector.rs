//! The server's side: connections dialled ahead of the visitors they wait for.

mod pace;

use std::future::Future;
use std::io;
use std::sync::Arc;
use std::time::Duration;

use kroma_pass::{Identity, PublicKey};
use serde::Deserialize;
use tokio::net::TcpStream;
use tokio::sync::{mpsc, watch};
use tokio::task::JoinSet;
use tokio::time::timeout;

use self::pace::Pace;
use crate::hello::{meet, Unmet};
use crate::visit::{Introduction, Visit};
use crate::{tune, Nonce, Refusal};

const AHEAD: usize = 8;
const ANSWER_WITHIN: Duration = Duration::from_secs(10);

/// One relay a server may be reached through.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Relay {
    /// The name it goes by, which a server signs its challenge for.
    pub name: String,
    /// Where it listens, `host:port`.
    pub address: String,
    pub key: PublicKey,
}

/// Where a server stands with a relay.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub enum Standing {
    /// There is no pass to show.
    #[default]
    Off,
    /// No connection was made yet.
    Dialling,
    /// Connections wait there for visitors.
    Open,
    /// The relay said no.
    Refused(Refusal),
    /// The relay cannot be reached, for this reason.
    Unreachable(String),
}

/// Opens a connection to a relay. Whoever decides what may leave this machine
/// has its say here.
pub trait Dial: Send + Sync + 'static {
    fn dial(&self, address: &str) -> impl Future<Output = io::Result<TcpStream>> + Send;
}

/// Keeps connections waiting at one relay for as long as there is a pass to
/// show, and gives each visitor that comes through to `visits`.
pub struct Connector<D> {
    pub dial: D,
    pub relay: Relay,
    pub identity: Arc<Identity>,
    /// The pass to show, empty for none.
    pub pass: watch::Receiver<String>,
    pub visits: mpsc::Sender<Visit>,
    pub standing: watch::Sender<Standing>,
}

impl<D: Dial> Connector<D> {
    /// Runs until nobody takes the visitors any more, or the future is dropped.
    pub async fn run(self) {
        let connector = Arc::new(self);
        let mut lines = JoinSet::new();
        for _ in 0..AHEAD {
            lines.spawn(connector.clone().keep_one());
        }
        lines.join_next().await;
    }

    async fn keep_one(self: Arc<Self>) {
        let mut pass = self.pass.clone();
        let mut pace = Pace::default();
        while let Some(shown) = self.shown(&mut pass).await {
            let turn = tokio::select! {
                turn = self.turn(&shown) => turn,
                _ = pass.wait_for(String::is_empty) => continue,
            };
            let wait = match turn {
                Ok(Some(visit)) => match self.visits.send(visit).await {
                    Ok(()) => continue,
                    Err(_) => return,
                },
                Ok(None) => pace.again(),
                Err(unmet) => self.told(unmet, &mut pace),
            };
            let _ = timeout(wait, pass.changed()).await;
        }
    }

    async fn shown(&self, pass: &mut watch::Receiver<String>) -> Option<String> {
        if pass.borrow_and_update().is_empty() {
            self.now(Standing::Off);
        }
        let shown = pass.wait_for(|pass| !pass.is_empty()).await.ok()?.clone();
        if *self.standing.borrow() == Standing::Off {
            self.now(Standing::Dialling);
        }
        Some(shown)
    }

    async fn turn(&self, pass: &str) -> Result<Option<Visit>, Unmet> {
        let (stream, nonce) = timeout(ANSWER_WITHIN, self.connect(pass))
            .await
            .map_err(|_| io::Error::from(io::ErrorKind::TimedOut))??;
        self.now(Standing::Open);
        Ok(self.visitor(stream, nonce).await)
    }

    async fn connect(&self, pass: &str) -> Result<(TcpStream, Nonce), Unmet> {
        let mut stream = self.dial.dial(&self.relay.address).await?;
        tune(&stream)?;
        let nonce = meet(&mut stream, &self.relay.name, (&self.identity, pass)).await?;
        Ok((stream, nonce))
    }

    async fn visitor(&self, mut stream: TcpStream, nonce: Nonce) -> Option<Visit> {
        match Introduction::read(&mut stream, &self.relay.key, &nonce).await {
            Ok(Introduction { from, first }) => Some(Visit {
                from,
                first,
                stream,
            }),
            Err(why) if why.kind() == io::ErrorKind::InvalidData => {
                tracing::warn!(relay = self.relay.name, "a visitor was refused: {why}");
                None
            }
            Err(_) => None,
        }
    }

    fn told(&self, unmet: Unmet, pace: &mut Pace) -> Duration {
        match unmet {
            Unmet::Refused(refusal) => {
                self.now(Standing::Refused(refusal));
                Pace::refused()
            }
            Unmet::Lost(why) => {
                self.now(Standing::Unreachable(why.to_string()));
                pace.later()
            }
        }
    }

    fn now(&self, standing: Standing) {
        self.standing.send_if_modified(|was| {
            let changed = *was != standing;
            *was = standing;
            changed
        });
    }
}

#[cfg(test)]
mod tests;
