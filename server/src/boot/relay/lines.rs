use std::sync::Arc;
use std::time::Duration;

use axum::Router;
use axum_server::Handle;
use kroma_engine::services::relay::Way;
use kroma_engine::services::server_key::{identity, RELAY_SETTING};
use kroma_engine::state::SharedState;
use kroma_pass::Identity;
use kroma_tls::{ByName, HostName};
use kroma_tunnel::{Connector, Relay, Standing, Visit};
use serde_json::Value;
use tokio::sync::{mpsc, watch};
use tokio::task::JoinSet;
use tokio::time::sleep;
use tracing::warn;

use super::dial::ByTheRules;
use super::visitors::{answer, SeenFrom};
use super::Reached;

const LOOK_EVERY: Duration = Duration::from_secs(1);
const MOST_WAITING: usize = 16;
const TIME_TO_FINISH: Duration = Duration::from_secs(3);

/// Opens and closes the connections to the relays as the setting asks, and says
/// where they stand.
pub(super) async fn follow(
    state: SharedState,
    served: (Router, ByName),
    tell: watch::Sender<Reached>,
) {
    let key = match identity(&state.settings, &state.db) {
        Ok(key) => Arc::new(key),
        Err(why) => return warn!("this server cannot be reached through a relay: {why:#}"),
    };
    let mut setting = Value::Null;
    let mut lines = None;
    loop {
        let wanted = state.settings.get(RELAY_SETTING);
        if wanted != setting {
            lines = followed(lines, (&wanted, &key), &served);
            setting = wanted;
        }
        let reached = lines.as_ref().map(Lines::reached).unwrap_or_default();
        let host = reached.host.as_ref().map(|host| host.0.clone());
        state.relay.stands(host, reached.standing.clone());
        tell.send_if_modified(|was| std::mem::replace(was, reached.clone()) != reached);
        sleep(LOOK_EVERY).await;
    }
}

fn followed(
    lines: Option<Lines>,
    (setting, key): (&Value, &Arc<Identity>),
    served: &(Router, ByName),
) -> Option<Lines> {
    let opened = Way::read(setting).and_then(|way| {
        let Some(way) = way else { return Ok(None) };
        let mut lines = match lines {
            Some(lines) => lines,
            None => Lines::open(key.clone(), served)?,
        };
        lines.lead(way);
        Ok(Some(lines))
    });
    opened.unwrap_or_else(|why| {
        warn!("this server cannot be reached through a relay: {why:#}");
        None
    })
}

/// The relays this server waits at. Dropped, it lets the visitors it has finish
/// what they were asking and sends them away.
struct Lines {
    key: Arc<Identity>,
    host: HostName,
    domain: Option<HostName>,
    pass: watch::Sender<String>,
    visits: mpsc::Sender<Visit>,
    waiting: Vec<Line>,
    visitors: Handle<SeenFrom>,
}

struct Line {
    relay: Relay,
    standing: watch::Receiver<Standing>,
    _connector: JoinSet<()>,
}

impl Lines {
    fn open(key: Arc<Identity>, (app, shown): &(Router, ByName)) -> anyhow::Result<Self> {
        let (visits, brought) = mpsc::channel(MOST_WAITING);
        Ok(Self {
            key,
            host: HostName(String::new()),
            domain: None,
            pass: watch::Sender::default(),
            visits,
            waiting: Vec::new(),
            visitors: answer(brought, app.clone(), shown)?,
        })
    }

    fn lead(&mut self, way: Way) {
        let host = HostName(way.host(&self.key.public()));
        let domain = way.domain.map(HostName);
        self.pass.send_replace(way.pass);
        if self.host != host || self.domain != domain {
            self.waiting.clear();
            self.host = host;
            self.domain = domain;
        }
        self.waiting.retain(|line| way.relays.contains(&line.relay));
        for relay in way.relays {
            if !self.waiting.iter().any(|line| line.relay == relay) {
                self.waiting.push(self.line(relay));
            }
        }
    }

    fn line(&self, relay: Relay) -> Line {
        let (stands, standing) = watch::channel(Standing::Dialling);
        let connector = Connector {
            dial: ByTheRules,
            relay: relay.clone(),
            identity: self.key.clone(),
            pass: self.pass.subscribe(),
            visits: self.visits.clone(),
            standing: stands,
        };
        let mut running = JoinSet::new();
        running.spawn(connector.run());
        Line {
            relay,
            standing,
            _connector: running,
        }
    }

    fn reached(&self) -> Reached {
        let standings = self.waiting.iter().map(|line| line.standing.borrow().clone());
        Reached {
            host: Some(self.host.clone()),
            domain: self.domain.clone(),
            standing: standings.min_by_key(rank).unwrap_or_default(),
        }
    }
}

impl Drop for Lines {
    fn drop(&mut self) {
        self.visitors.graceful_shutdown(Some(TIME_TO_FINISH));
    }
}

fn rank(standing: &Standing) -> u8 {
    match standing {
        Standing::Open => 0,
        Standing::Dialling => 1,
        Standing::Refused(_) => 2,
        Standing::Unreachable(_) => 3,
        Standing::Off => 4,
    }
}

#[cfg(test)]
mod tests {
    use kroma_tunnel::Refusal;

    use super::*;

    #[test]
    fn a_relay_that_serves_comes_before_one_that_may_and_one_that_does_not() {
        let best_first = [
            Standing::Open,
            Standing::Dialling,
            Standing::Refused(Refusal::Blocked),
            Standing::Unreachable("timed out".into()),
            Standing::Off,
        ];

        assert!(best_first.is_sorted_by_key(rank));
    }
}
