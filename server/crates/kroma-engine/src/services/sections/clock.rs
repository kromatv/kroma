//! Where each viewer is in their day. A server has one clock and its viewers
//! may each have another, so what follows the hour, the weekday or the month
//! reads the clock their client last told.

use std::collections::HashMap;
use std::ops::RangeInclusive;
use std::sync::{Mutex, PoisonError};

use time::{OffsetDateTime, UtcOffset};

const DAY: i64 = 86_400;
const ON_EARTH: RangeInclusive<i32> = -12 * 60..=14 * 60;

/// How far each viewer's clock is from UTC, as their client last told.
#[derive(Default)]
pub struct Clocks(Mutex<HashMap<String, UtcOffset>>);

impl Clocks {
    /// Keeps that the clock of `user_id` is `minutes` ahead of UTC. An offset
    /// no place on Earth has is not believed.
    pub fn told(&self, user_id: &str, minutes: Option<i32>) {
        let offset = minutes
            .filter(|minutes| ON_EARTH.contains(minutes))
            .and_then(|minutes| UtcOffset::from_whole_seconds(minutes * 60).ok());
        if let Some(offset) = offset {
            let mut held = self.0.lock().unwrap_or_else(PoisonError::into_inner);
            held.insert(user_id.to_string(), offset);
        }
    }

    /// What the clock of `user_id` shows at `now` (Unix seconds), UTC while
    /// nobody told.
    pub fn at(&self, user_id: &str, now: i64) -> OffsetDateTime {
        let held = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        let offset = held.get(user_id).copied().unwrap_or(UtcOffset::UTC);
        let utc = OffsetDateTime::from_unix_timestamp(now).unwrap_or(OffsetDateTime::UNIX_EPOCH);
        utc.to_offset(offset)
    }

    /// The days since the epoch on the clock of `user_id` at `now`, so that a
    /// day turns at their midnight.
    pub fn day(&self, user_id: &str, now: i64) -> i64 {
        let local = self.at(user_id, now);
        (local.unix_timestamp() + i64::from(local.offset().whole_seconds())).div_euclid(DAY)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOON: i64 = 20_000 * DAY + 12 * 3_600;

    fn told(minutes: Option<i32>) -> Clocks {
        let clocks = Clocks::default();
        clocks.told("ana", minutes);
        clocks
    }

    #[test]
    fn a_day_turns_at_the_viewer_s_midnight() {
        let auckland = told(Some(13 * 60));

        assert_eq!(auckland.at("ana", NOON).hour(), 1);
        assert_eq!(auckland.day("ana", NOON), 20_001);
        assert_eq!(auckland.day("bob", NOON), 20_000);
    }

    #[test]
    fn a_viewer_west_of_greenwich_is_still_in_the_day_before() {
        let honolulu = told(Some(-10 * 60));

        assert_eq!(honolulu.day("ana", 20_000 * DAY + 3_600), 19_999);
    }

    #[test]
    fn the_last_clock_told_stands_and_one_no_place_has_is_not_believed() {
        let clocks = told(Some(120));

        for minutes in [Some(14 * 60 + 1), Some(-12 * 60 - 1), Some(i32::MAX), None] {
            clocks.told("ana", minutes);
        }
        let kept = clocks.at("ana", NOON).hour();
        clocks.told("ana", Some(60));

        assert_eq!((kept, clocks.at("ana", NOON).hour()), (14, 13));
    }
}
