//! The signals the generator selects sections off: *when* it is, plus a light
//! read of the viewer, on the viewer's own clock. Built once per `/api/home`
//! request.

use time::{OffsetDateTime, Weekday};

use crate::db::{self, Pool};
use crate::model::WatchThresholds;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PartOfDay {
    Morning,
    Afternoon,
    Evening,
    LateNight,
}

pub struct Context {
    pub month: u8,
    pub weekday: Weekday,
    pub part_of_day: PartOfDay,
    // What "Continue watching" already occupies on the same screen.
    pub in_progress: Vec<String>,
}

impl PartOfDay {
    pub fn at(hour: u8) -> Self {
        match hour {
            5..=11 => Self::Morning,
            12..=17 => Self::Afternoon,
            18..=22 => Self::Evening,
            _ => Self::LateNight,
        }
    }
}

impl Context {
    #[tracing::instrument(level = "trace", skip_all, name = "Context::build")]
    pub fn build(
        pool: &Pool,
        (user_id, now): (&str, OffsetDateTime),
        thresholds: WatchThresholds,
    ) -> Self {
        let in_progress = db::continue_watching_ids(pool, user_id, thresholds);
        Self::at(now, in_progress.unwrap_or_default())
    }

    pub fn at(now: OffsetDateTime, in_progress: Vec<String>) -> Self {
        Self {
            month: u8::from(now.month()),
            weekday: now.weekday(),
            part_of_day: PartOfDay::at(now.hour()),
            in_progress,
        }
    }

    pub fn is_weekend(&self) -> bool {
        matches!(self.weekday, Weekday::Saturday | Weekday::Sunday)
    }

    pub fn is_evening(&self) -> bool {
        matches!(self.part_of_day, PartOfDay::Evening | PartOfDay::LateNight)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ctx(weekday: Weekday, part: PartOfDay) -> Context {
        Context {
            month: 1,
            weekday,
            part_of_day: part,
            in_progress: Vec::new(),
        }
    }

    #[test]
    fn is_weekend_only_saturday_and_sunday() {
        assert!(ctx(Weekday::Saturday, PartOfDay::Morning).is_weekend());
        assert!(ctx(Weekday::Sunday, PartOfDay::Morning).is_weekend());
        assert!(!ctx(Weekday::Monday, PartOfDay::Morning).is_weekend());
        assert!(!ctx(Weekday::Friday, PartOfDay::Morning).is_weekend());
    }

    #[test]
    fn is_evening_covers_evening_and_late_night() {
        assert!(ctx(Weekday::Monday, PartOfDay::Evening).is_evening());
        assert!(ctx(Weekday::Monday, PartOfDay::LateNight).is_evening());
        assert!(!ctx(Weekday::Monday, PartOfDay::Morning).is_evening());
        assert!(!ctx(Weekday::Monday, PartOfDay::Afternoon).is_evening());
    }
}
