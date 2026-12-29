//! KV1 is a switch: whoever has it off is given what ffmpeg makes.

use std::time::Instant;

use super::Asked;
use super::key::same_program;
use super::reclaim::is_quiet;
use super::room::Places;
use super::session::{Session, Sessions};
use crate::VideoEngine;

impl Session {
    pub(super) fn is_given_to(&self, engine: VideoEngine) -> bool {
        engine == VideoEngine::Kv1 || Places::of(self) == Places::Ffmpeg
    }
}

impl Sessions {
    // One that somebody else is watching goes on: its addresses are the ones they
    // are reading, so it answers `asked` too where it began at the same second.
    pub(super) async fn leave_kv1(&self, asked: &Asked<'_>) {
        let (key, now) = (asked.key(), Instant::now());
        let mut map = self.inner.lock().await;
        let mut left = Vec::new();
        for (other, session) in map.iter() {
            if session.is_given_to(asked.engine) || !same_program(other, &key) {
                continue;
            }
            if session.opened_by(asked.opener) || is_quiet(*session.last_access.lock().await, now) {
                left.push(other.clone());
            }
        }
        for key in left {
            self.evict(&mut map, &key).await;
        }
    }
}

#[cfg(test)]
mod tests;
