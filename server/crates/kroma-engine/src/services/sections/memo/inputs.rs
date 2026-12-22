use anyhow::Result;
use time::OffsetDateTime;

use crate::db::{self, HomeActivity, Pool};
use crate::model::WatchThresholds;
use crate::services::sections::context::PartOfDay;
use crate::services::settings;
use crate::services::watched::WatchedBy;
use crate::state::SharedState;

use super::DAY_MS;

#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct Inputs {
    pub(super) catalog: u64,
    pub(super) activity: HomeActivity,
    pub(super) moved: u64,
    pub(super) day: i64,
    pub(super) part_of_day: PartOfDay,
    pub(super) show_recent: bool,
    pub(super) thresholds: WatchThresholds,
}

impl Inputs {
    pub(super) fn read(state: &SharedState, user_id: &str, now_ms: i64) -> Result<Self> {
        let hour = OffsetDateTime::from_unix_timestamp(now_ms.div_euclid(1000))?.hour();
        Ok(Self {
            catalog: state.events.catalog_version(),
            activity: state.home.activity.of(&state.db, user_id)?,
            moved: state.home.moves.of(user_id),
            day: now_ms.div_euclid(DAY_MS),
            part_of_day: PartOfDay::at(hour),
            show_recent: state.settings.get_bool("showRecentHome", true),
            thresholds: settings::watch_thresholds(&state.settings),
        })
    }

    pub(super) fn alike_but_for_what_may_lag(&self, other: &Self) -> bool {
        let mut lagged = other.clone();
        lagged.activity.plays.clone_from(&self.activity.plays);
        lagged.activity.vectors.clone_from(&self.activity.vectors);
        lagged.activity.progress.clone_from(&self.activity.progress);
        lagged.activity.watched.clone_from(&self.activity.watched);
        (lagged.day, lagged.part_of_day) = (self.day, self.part_of_day);
        lagged == *self
    }

    pub(super) fn watched_as(&self, other: &Self) -> bool {
        let (ours, theirs) = (&self.activity, &other.activity);
        (&ours.progress, &ours.watched) == (&theirs.progress, &theirs.watched)
    }
}

pub(super) struct Activity(WatchedBy<String, HomeActivity>);

impl Activity {
    pub(super) fn new(pool: &Pool) -> Self {
        Self(WatchedBy::new(pool, db::HOME_ACTIVITY_TABLES))
    }

    fn of(&self, pool: &Pool, user_id: &str) -> Result<HomeActivity> {
        let held = self.0.get(pool, user_id.to_string(), |pool| {
            db::home_activity(pool, user_id)
        })?;
        Ok(HomeActivity::clone(&held))
    }
}

#[cfg(test)]
mod tests;
