//! How long to wait before searching a wanted row again. Recency-driven: an
//! episode that aired an hour ago is retried in minutes, a gap from 2019 in
//! days, so a large ledger cannot starve a weekly show.
//!
//! This half picks the BASE delay from the air date. The per-row attempt
//! multiplier and the cap are applied by `db::schedule_next_search`, which owns
//! the stored counter.

const MINUTE: i64 = 60_000;
const HOUR: i64 = 60 * MINUTE;
const DAY: i64 = 24 * HOUR;

// `None` when either date is absent or unparseable, which callers read as
// "old": a row with no air date is a legacy row or a special, not a fresh
// episode.
fn days_since(air_date: Option<&str>, today: &str) -> Option<i64> {
    let air = civil_days(air_date?)?;
    Some(civil_days(today)? - air)
}

// Days since the epoch for a `YYYY-MM-DD` date, via Howard Hinnant's civil
// algorithm. Only the difference of two of these is ever used.
fn civil_days(ymd: &str) -> Option<i64> {
    let (year, month, day) = ymd_of(ymd)?;
    let year = if month <= 2 { year - 1 } else { year };
    let (era, year_of_era) = (year.div_euclid(400), year.rem_euclid(400));
    let day_of_year = (153 * ((month + 9) % 12) + 2) / 5 + day - 1;
    let leap_days = year_of_era / 4 - year_of_era / 100;
    let day_of_era = year_of_era * 365 + leap_days + day_of_year;
    Some(era * 146_097 + day_of_era - 719_468)
}

fn ymd_of(text: &str) -> Option<(i64, i64, i64)> {
    let parts: Option<Vec<i64>> = text
        .split('-')
        .take(3)
        .map(|part| part.parse().ok())
        .collect();
    let [year, month, day] = parts?[..] else {
        return None;
    };
    let on_the_calendar = (1..=12).contains(&month) && (1..=31).contains(&day);
    on_the_calendar.then_some((year, month, day))
}

/// The base gap between two searches of a row that aired on `air_date`. A row
/// airing right now is worth a quarter-hour; one from years ago is not worth a
/// daily round trip.
pub fn base_delay_ms(air_date: Option<&str>, today: &str) -> i64 {
    match days_since(air_date, today) {
        // Still to come, or aired today: the release is landing right now.
        Some(d) if d <= 1 => 15 * MINUTE,
        Some(d) if d <= 7 => HOUR,
        Some(d) if d <= 30 => 6 * HOUR,
        Some(d) if d <= 365 => DAY,
        _ => kroma::db::MAX_SEARCH_DELAY_MS,
    }
}

#[cfg(test)]
mod tests;
