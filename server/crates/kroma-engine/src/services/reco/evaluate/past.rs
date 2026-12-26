use anyhow::Result;

use crate::db::{self, Asked, ForYouShown, TitleFacts, ViewingEvent};
use crate::services::sections::VectorCache;
use crate::services::settings::played_percent;
use crate::state::SharedState;

use super::super::replay::{self, Target};
use super::Replay;

/// Everything the server keeps that a replay reads.
pub struct Past {
    pub events: Vec<ViewingEvent>,
    pub shown: Vec<ForYouShown>,
    library: Vec<TitleFacts>,
    asked: Vec<Asked>,
}

impl Past {
    pub fn read(state: &SharedState) -> Result<Self> {
        state.vectors.refresh_if_stale(&state.db)?;
        Ok(Self {
            events: db::viewing_events(&state.db, played_percent(&state.settings))?,
            shown: db::for_you_shown_since(&state.db, 0)?,
            library: db::title_facts(&state.db)?,
            asked: db::asked(&state.db)?,
        })
    }

    /// Every title a viewer first finished since `since` (Unix seconds), oldest
    /// first.
    pub fn targets(&self, since: i64) -> Vec<Target> {
        replay::targets(&self.events, since)
    }

    pub fn replay<'a>(&'a self, vectors: &'a VectorCache) -> Replay<'a> {
        let Self {
            events,
            shown,
            library,
            asked,
        } = self;
        Replay {
            library,
            events,
            asked,
            shown,
            vectors,
        }
    }
}
