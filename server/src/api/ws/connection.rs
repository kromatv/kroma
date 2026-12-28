use axum::extract::ws::{Message, WebSocket};
use tokio::sync::broadcast::error::RecvError;

use super::cast_ends::CastEnds;
use super::seat::Seat;
use super::viewer::Reading;
use super::Viewer;
use crate::infra::events::{Envelope, ServerEvent};
use crate::services::flags;
use crate::state::SharedState;

pub(super) async fn pump(mut socket: WebSocket, state: SharedState, mut who: Viewer) {
    let mut rx = state.events.subscribe();

    let Some(hello) = hello_frame(&state, &who) else {
        return;
    };
    if socket.send(hello).await.is_err() {
        return;
    }
    let seat = Seat::open(&state, who.television());

    // Periodic ping so a half-open socket (client vanished without a Close
    // frame) is detected as a failed send rather than lingering forever.
    let mut keepalive = tokio::time::interval(std::time::Duration::from_secs(30));
    keepalive.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    keepalive.reset(); // skip the immediate first tick
    let mut answered = true;

    let mut ends = CastEnds::open();

    loop {
        tokio::select! {
            event = rx.recv() => match event {
                Ok(env) => {
                    if !forward(&mut socket, seat.reading(&who), &env).await {
                        break;
                    }
                }
                Err(RecvError::Lagged(_)) => continue,
                Err(RecvError::Closed) => break,
            },
            incoming = socket.recv() => match incoming {
                None | Some(Ok(Message::Close(_))) | Some(Err(_)) => break,
                Some(Ok(Message::Text(text))) => {
                    // Unrecognized frames are ignored, not fatal: an older server
                    // must not drop the socket of a newer client.
                    if let Some(message) = seat.read(&who, &text) {
                        ends.hear((&state, &who), message).await;
                    }
                }
                Some(Ok(Message::Pong(_))) => answered = true,
                _ => {}
            },
            _ = keepalive.tick() => {
                if !answered || !who.still_signed_in(&state).await {
                    break;
                }
                ends.keep_alive(&state);
                answered = false;
                if socket.send(Message::Ping(Default::default())).await.is_err() {
                    break;
                }
            }
        }
    }

    ends.close((&state, &who));
}

async fn forward(socket: &mut WebSocket, reading: Reading<'_>, env: &Envelope) -> bool {
    let Some(payload) = env.payload_for_reader(&reading).await else {
        return true;
    };
    socket
        .send(Message::Text(payload.to_string().into()))
        .await
        .is_ok()
}

fn hello_frame(state: &SharedState, who: &Viewer) -> Option<Message> {
    let hello = ServerEvent::Hello {
        version: crate::VERSION,
        flags: flags::of(state, who.user()),
    };
    let json = serde_json::to_string(&hello).ok()?;
    Some(Message::Text(json.into()))
}
