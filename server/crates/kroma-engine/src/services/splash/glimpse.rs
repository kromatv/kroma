//! A small copy of the picture behind the sign-in screen, light enough to
//! travel inside the page that draws it.

use std::path::PathBuf;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use base64::Engine;
use base64::engine::general_purpose::STANDARD;

use super::{Picture, covers};
use crate::i18n::DEFAULT_LOCALE;
use crate::infra::image::{images_dir, small_copy};
use crate::services::auth::random_u32;
use crate::services::remote_art;
use crate::state::SharedState;

const WIDTH: u32 = 160;
const MADE_AT_MOST_EVERY: Duration = Duration::from_secs(10);

/// One draw, and a small copy of the picture it begins with.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Glimpse {
    pub draw: u32,
    /// The copy, as a `data:` address.
    pub picture: String,
}

/// The glimpse the next page opens with, made before anybody asks for it.
#[derive(Default)]
pub struct Glimpses(Mutex<Next>);

#[derive(Default)]
struct Next {
    made: Option<Arc<Glimpse>>,
    begun: Option<Instant>,
}

impl Glimpses {
    /// Has the next page open with `glimpse`.
    pub fn hold(&self, glimpse: Glimpse) {
        self.next().made = Some(Arc::new(glimpse));
    }

    fn next(&self) -> MutexGuard<'_, Next> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn begins(&self, now: Instant) -> bool {
        let mut next = self.next();
        let is_due = next
            .begun
            .is_none_or(|begun| now.duration_since(begun) >= MADE_AT_MOST_EVERY);
        if is_due {
            next.begun = Some(now);
        }
        is_due
    }
}

/// The last glimpse made, or `None` before the first one is. Another is made
/// behind the answer, for the page after this one, unless one was begun less
/// than ten seconds ago.
pub fn at_hand(state: &SharedState) -> Option<Arc<Glimpse>> {
    if state.glimpses.begins(Instant::now()) {
        let state = state.clone();
        tokio::spawn(async move {
            if let Some(glimpse) = glimpse_of(&state, random_u32()).await {
                state.glimpses.hold(glimpse);
            }
        });
    }
    state.glimpses.next().made.clone()
}

async fn glimpse_of(state: &SharedState, draw: u32) -> Option<Glimpse> {
    let path = first_picture(state, draw).await?;
    let copied = tokio::task::spawn_blocking(move || small_copy(&path, WIDTH)).await;
    let copy = STANDARD.encode(copied.ok()??);
    let picture = format!("data:image/webp;base64,{copy}");
    Some(Glimpse { draw, picture })
}

async fn first_picture(state: &SharedState, draw: u32) -> Option<PathBuf> {
    let drawn = state.clone();
    let covers = tokio::task::spawn_blocking(move || covers(&drawn, DEFAULT_LOCALE, draw)).await;
    let first = covers.ok()?.ok()?.into_iter().next()?;
    let data_dir = &state.config.data_dir;
    match Picture::of(&first)? {
        Picture::Kept(name) => Some(images_dir(data_dir).join(name)),
        Picture::Hosted(art) => remote_art::fetch(data_dir, remote_art::PROVIDER, art).await,
    }
}

#[cfg(test)]
mod tests;
