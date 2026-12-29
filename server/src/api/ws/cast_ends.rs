use super::Viewer;
use super::cast::{
    KickOrder, Seat, cast_control, cast_hello, cast_kick, cast_state, release_controller,
};
use super::message::ClientMessage;
use crate::infra::events::ServerEvent;
use crate::model::CastPlayback;
use crate::services::auth::random_token;
use crate::services::cast::Hello;
use crate::state::SharedState;

/// What one socket is to the cast roster: the television it attached, and the
/// remote it holds. The socket is the presence of both, so they leave with it.
/// The remote's id is minted here, never taken from the client, so the name a
/// television shows cannot be forged.
pub(super) struct CastEnds {
    receiver: Option<String>,
    controller_id: String,
    controlling: bool,
}

impl CastEnds {
    pub(super) fn open() -> Self {
        Self {
            receiver: None,
            controller_id: random_token(),
            controlling: false,
        }
    }

    pub(super) async fn hear(
        &mut self,
        (state, who): (&SharedState, &Viewer),
        message: ClientMessage,
    ) {
        match message {
            ClientMessage::Hello {
                receiver_id,
                name,
                platform,
                wake,
            } => {
                let hello = Hello {
                    receiver_id,
                    name,
                    platform,
                };
                cast_hello(state, who, &mut self.receiver, hello, wake);
            }
            ClientMessage::State { playback } => self.play((state, who), playback).await,
            ClientMessage::Ack { seq } => self.ack(state, seq),
            ClientMessage::Control { receiver_id, name } => {
                self.control((state, who), receiver_id, name);
            }
            ClientMessage::Release => self.release(state),
            ClientMessage::Kick { controller_id } => self.kick((state, who), controller_id),
        }
    }

    /// Counts the socket's own liveness as the television's: a paused film sends
    /// nothing for minutes and must not age out of the roster.
    pub(super) fn keep_alive(&self, state: &SharedState) {
        if let Some(id) = &self.receiver {
            state.cast.touch(id);
        }
    }

    pub(super) fn close(mut self, (state, who): (&SharedState, &Viewer)) {
        let receiver = self.receiver.take();
        let gone = receiver.filter(|id| state.cast.remove_owned(id, who.id()));
        if let Some(receiver_id) = gone {
            let gone = ServerEvent::CastReceiverGone { receiver_id };
            state.events.publish_to(who.id(), gone);
        }
        if self.controlling {
            self.release(state);
        }
    }

    async fn play(&self, (state, who): (&SharedState, &Viewer), playback: Option<CastPlayback>) {
        if let Some(id) = self.receiver.clone() {
            cast_state(state, who, id, playback).await;
        }
    }

    fn ack(&self, state: &SharedState, seq: u64) {
        if let Some(id) = &self.receiver {
            state.cast.ack(id, seq);
        }
    }

    fn control(
        &mut self,
        (state, who): (&SharedState, &Viewer),
        receiver_id: String,
        name: String,
    ) {
        if !who.can_cast() {
            return;
        }
        self.controlling = true;
        let seat = Seat {
            controller_id: self.controller_id.clone(),
            receiver_id,
            name,
        };
        cast_control(state, who, seat);
    }

    fn release(&mut self, state: &SharedState) {
        self.controlling = false;
        release_controller(state, &self.controller_id);
    }

    fn kick(&self, (state, who): (&SharedState, &Viewer), controller_id: String) {
        if let Some(receiver_id) = self.receiver.clone() {
            let order = KickOrder {
                receiver_id,
                controller_id,
            };
            cast_kick(state, who, order);
        }
    }
}
