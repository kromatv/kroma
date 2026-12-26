use crate::db::Suggested;

const HOUR: i64 = 3_600;
const DAY: i64 = 24 * HOUR;

const SITTING_ENDS_AFTER: i64 = 3 * HOUR;
const SITTINGS_NEEDED: usize = 4;
const SITTINGS_READ: usize = 20;

const REST_DAYS: i64 = 7;
const MOST_DOUBLINGS: usize = 3;
const EARLY: i64 = 2 * HOUR;

/// Whether `now` is in the hour before the one a viewer usually sits down to
/// watch at, read from when they started to play something, the earliest first.
/// Never while they have not done so often enough to have a usual hour.
pub(super) fn is_near(starts: &[i64], now: i64) -> bool {
    usual_hour(&sittings(starts)) == Some(hour_of(now + HOUR))
}

/// Whether a viewer told of `told`, the earliest first, may be told of another
/// title: a week after the last one, twice as long for each of the latest that
/// they left alone, up to eight weeks.
pub(super) fn is_rested(
    told: &[Suggested],
    followed: impl Fn(&Suggested) -> bool,
    now: i64,
) -> bool {
    let left = told.iter().rev().take_while(|one| !followed(one)).count();
    let days = REST_DAYS << left.min(MOST_DOUBLINGS);
    told.last()
        .is_none_or(|last| now - last.at >= days * DAY - EARLY)
}

fn sittings(starts: &[i64]) -> Vec<i64> {
    let mut last = None;
    let first_of_one = |at: &i64| {
        last.replace(*at)
            .is_none_or(|before| at - before > SITTING_ENDS_AFTER)
    };
    let first: Vec<i64> = starts.iter().copied().filter(first_of_one).collect();
    first[first.len().saturating_sub(SITTINGS_READ)..].to_vec()
}

fn usual_hour(sittings: &[i64]) -> Option<i64> {
    let around = |hour: i64| -> usize {
        sittings
            .iter()
            .map(|at| match (hour_of(*at) - hour).rem_euclid(24) {
                0 => 2,
                1 | 23 => 1,
                _ => 0,
            })
            .sum()
    };
    let known = sittings.len() >= SITTINGS_NEEDED;
    known
        .then(|| (0..24).rev().max_by_key(|hour| around(*hour)))
        .flatten()
}

fn hour_of(at: i64) -> i64 {
    at.div_euclid(HOUR).rem_euclid(24)
}

#[cfg(test)]
mod tests;
