//! The covers behind the anonymous sign-in screen.

pub mod glimpse;

use anyhow::Result;

use super::remote_art::Art;
use super::sections::world::with_world;
use crate::model::{SplashEntry, SplashSample};
use crate::state::SharedState;

const FROM_THE_LIBRARY: usize = 12;
const COVERS: usize = 40;

const KEPT_PICTURES: &str = "/api/images/";

/// The covers one `draw` gives: a small sample of the library, filled with what
/// the world watches this week when the library has little artwork, or none.
pub fn covers(state: &SharedState, locale: &'static str, draw: u32) -> Result<Vec<SplashEntry>> {
    let sample = SplashSample {
        draw,
        count: FROM_THE_LIBRARY,
    };
    let held = state.listings.covers(&state.db, locale, sample)?;
    Ok(with_world(state, held, COVERS))
}

/// Where the picture of a cover is read from.
#[derive(Debug, PartialEq, Eq)]
pub enum Picture<'a> {
    /// The name of one this server keeps.
    Kept(&'a str),
    /// One the provider hosts.
    Hosted(Art<'a>),
}

impl<'a> Picture<'a> {
    /// The picture of `cover`, or `None` when this server cannot answer for it.
    pub fn of(cover: &'a SplashEntry) -> Option<Self> {
        let url = &cover.backdrop_url;
        url.strip_prefix(KEPT_PICTURES)
            .map(Self::Kept)
            .or_else(|| Art::of_url(url).map(Self::Hosted))
    }
}

#[cfg(test)]
mod tests;
