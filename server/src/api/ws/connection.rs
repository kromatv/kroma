use std::time::Duration;

use axum::extract::ws::{Message, WebSocket};
use serde_json::json;
use tokio::sync::broadcast::error::RecvError;
use tokio::sync::broadcast::Receiver;
use tokio::time::{interval_at, Instant, Interval, MissedTickBehavior};

use super::cast_ends::CastEnds;
use super::seat::Seat;
use super::Viewer;
use crate::infra::events::{Envelope, ServerEvent};
use crate::services::flags;
use crate::state::SharedState;

const KEEPALIVE: Duration = Duration::from_secs(30);

struct Connection {
    socket: WebSocket,
    state: SharedState,
    who: Viewer,
    seat: Seat,
    ends: CastEnds,
    events: Receiver<Envelope>,
    keepalive: Interval,
    answered: bool,
}

pub(super) async fn pump(socket: WebSocket, state: SharedState, who: Viewer) {
    let mut connection = Connection::new(socket, state, who);
    connection.greet().await;
    while connection.turn().await {}
    connection.ends.close((&connection.state, &connection.who));
}

fn keepalive() -> Interval {
    let mut keepalive = interval_at(Instant::now() + KEEPALIVE, KEEPALIVE);
    keepalive.set_missed_tick_behavior(MissedTickBehavior::Skip);
    keepalive
}

impl Connection {
    fn new(socket: WebSocket, state: SharedState, who: Viewer) -> Self {
        Self {
            events: state.events.subscribe(),
            seat: Seat::open(&state, who.television()),
            ends: CastEnds::open(),
            keepalive: keepalive(),
            answered: true,
            socket,
            state,
            who,
        }
    }

    async fn greet(&mut self) -> bool {
        let hello = json!(ServerEvent::Hello {
            version: crate::VERSION,
            flags: flags::of(&self.state, self.who.user()),
        });
        self.say(Message::Text(hello.to_string().into())).await
    }

    async fn say(&mut self, message: Message) -> bool {
        self.socket.send(message).await.is_ok()
    }

    async fn turn(&mut self) -> bool {
        tokio::select! {
            event = self.events.recv() => self.tell(event).await,
            incoming = self.socket.recv() => self.hear(incoming).await,
            _ = self.keepalive.tick() => self.check().await,
        }
    }

    async fn tell(&mut self, event: Result<Envelope, RecvError>) -> bool {
        let env = match event {
            Ok(env) => env,
            Err(missed) => return missed != RecvError::Closed,
        };
        let reading = self.seat.reading(&self.who);
        match env.payload_for_reader(&reading).await {
            Some(payload) => self.say(Message::Text(payload.to_string().into())).await,
            None => true,
        }
    }

    async fn hear(&mut self, incoming: Option<Result<Message, axum::Error>>) -> bool {
        match incoming {
            Some(Ok(Message::Text(text))) => self.read(&text).await,
            Some(Ok(Message::Pong(_))) => self.answered = true,
            None | Some(Ok(Message::Close(_)) | Err(_)) => return false,
            _ => {}
        }
        true
    }

    // Unrecognized frames are ignored, not fatal: an older server must not drop
    // the socket of a newer client.
    async fn read(&mut self, text: &str) {
        if let Some(message) = self.seat.read(&self.who, text) {
            self.ends.hear((&self.state, &self.who), message).await;
        }
    }

    // The ping makes a half-open socket (a client that vanished without a Close
    // frame) show as one that never answers rather than linger forever.
    async fn check(&mut self) -> bool {
        if !self.answered || !self.who.still_signed_in(&self.state).await {
            return false;
        }
        self.ends.keep_alive(&self.state);
        self.answered = false;
        self.say(Message::Ping(Default::default())).await
    }
}
