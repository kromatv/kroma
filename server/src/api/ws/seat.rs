use super::message::ClientMessage;
use super::viewer::Reading;
use super::{Viewer, lan, screen};
use crate::state::SharedState;

pub(super) struct Seat {
    pub(super) state: SharedState,
    pub(super) connection: u64,
    pub(super) device: Option<String>,
}

impl Seat {
    pub(super) fn open(state: &SharedState, device: Option<String>) -> Self {
        Self {
            state: state.clone(),
            connection: state.sockets.connection(),
            device,
        }
    }

    pub(super) fn reading<'a>(&'a self, who: &'a Viewer) -> Reading<'a> {
        Reading {
            state: &self.state,
            who,
            connection: self.connection,
        }
    }

    pub(super) fn read(&self, who: &Viewer, text: &str) -> Option<ClientMessage> {
        if lan::read(self, text) {
            return None;
        }
        screen::read(self, who, text)
    }
}

impl Drop for Seat {
    fn drop(&mut self) {
        self.state.sockets.screens.forget(self.connection);
        self.state.sockets.lan.forget(self.connection);
    }
}
