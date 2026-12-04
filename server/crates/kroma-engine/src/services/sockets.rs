//! What the server asks of a signed-in client down its event socket and waits
//! on: what a screen shows, and a request a television makes on its own
//! network. Each socket is named by a number for the life of the process.

use std::sync::atomic::{AtomicU64, Ordering};

use crate::services::lan_requests::LanRequests;
use crate::services::screens::Screens;

/// The screens and the televisions listening on event sockets.
#[derive(Default)]
pub struct Sockets {
    pub screens: Screens,
    pub lan: LanRequests,
    connections: AtomicU64,
}

impl Sockets {
    /// A number naming one event socket for the life of the process.
    pub fn connection(&self) -> u64 {
        self.connections.fetch_add(1, Ordering::Relaxed) + 1
    }
}
