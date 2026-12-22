use std::sync::LazyLock;

use chrono::{Datelike, Duration, NaiveDate, NaiveDateTime, NaiveTime, Timelike};
use regex::Regex;

static AGO: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?:(\d+)|a|an)\s*(sec|min|hour|day|week|month|year)").expect("a constant pattern")
});

pub(super) fn parse_relative(v: &str, now: NaiveDateTime) -> Option<NaiveDateTime> {
    match v.to_lowercase().trim() {
        "just now" | "now" => Some(now),
        "today" => Some(midnight(now)),
        "yesterday" => Some(midnight(now - Duration::days(1))),
        phrase => some_time_ago(phrase, now),
    }
}

fn midnight(at: NaiveDateTime) -> NaiveDateTime {
    at.date().and_time(NaiveTime::MIN)
}

fn some_time_ago(phrase: &str, now: NaiveDateTime) -> Option<NaiveDateTime> {
    let caps = AGO.captures(phrase)?;
    let count = caps
        .get(1)
        .and_then(|digits| digits.as_str().parse().ok())
        .unwrap_or(1);
    Some(go_back(now, count, &caps[2]))
}

fn go_back(now: NaiveDateTime, count: i64, unit: &str) -> NaiveDateTime {
    match unit {
        "sec" => now - Duration::seconds(count),
        "min" => now - Duration::minutes(count),
        "hour" => now - Duration::hours(count),
        "day" => now - Duration::days(count),
        "week" => now - Duration::weeks(count),
        "month" => sub_months(now, count),
        _ => now.with_year(now.year() - count as i32).unwrap_or(now),
    }
}

fn sub_months(dt: NaiveDateTime, months: i64) -> NaiveDateTime {
    let total = dt.year() as i64 * 12 + (dt.month0() as i64) - months;
    let year = (total.div_euclid(12)) as i32;
    let month0 = total.rem_euclid(12) as u32;
    let day = dt.day().min(28); // clamp to avoid invalid dates
    NaiveDate::from_ymd_opt(year, month0 + 1, day)
        .and_then(|d| d.and_hms_opt(dt.hour(), dt.minute(), dt.second()))
        .unwrap_or(dt)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(date: (i32, u32, u32), time: (u32, u32, u32)) -> NaiveDateTime {
        NaiveDate::from_ymd_opt(date.0, date.1, date.2)
            .and_then(|day| day.and_hms_opt(time.0, time.1, time.2))
            .unwrap()
    }

    #[track_caller]
    fn reads(phrase: &str, expected: NaiveDateTime) {
        let now = at((2024, 3, 15), (12, 30, 45));

        assert_eq!(parse_relative(phrase, now), Some(expected), "{phrase}");
    }

    #[test]
    fn now_is_the_moment_it_was_read() {
        reads("just now", at((2024, 3, 15), (12, 30, 45)));
        reads(" NOW ", at((2024, 3, 15), (12, 30, 45)));
    }

    #[test]
    fn today_and_yesterday_start_at_midnight() {
        reads("Today", at((2024, 3, 15), (0, 0, 0)));
        reads("yesterday", at((2024, 3, 14), (0, 0, 0)));
    }

    #[test]
    fn a_count_of_a_unit_goes_back_by_that_much() {
        reads("5 seconds ago", at((2024, 3, 15), (12, 30, 40)));
        reads("30 mins ago", at((2024, 3, 15), (12, 0, 45)));
        reads("2 hours", at((2024, 3, 15), (10, 30, 45)));
        reads("3 days ago", at((2024, 3, 12), (12, 30, 45)));
        reads("2 weeks ago", at((2024, 3, 1), (12, 30, 45)));
        reads("4 months ago", at((2023, 11, 15), (12, 30, 45)));
        reads("10 years ago", at((2014, 3, 15), (12, 30, 45)));
    }

    #[test]
    fn an_article_counts_as_one() {
        reads("an hour ago", at((2024, 3, 15), (11, 30, 45)));
        reads("a day ago", at((2024, 3, 14), (12, 30, 45)));
    }

    #[test]
    fn a_phrase_that_names_no_unit_is_not_relative() {
        let now = at((2024, 3, 15), (12, 30, 45));

        assert_eq!(parse_relative("garbage nonsense", now), None);
    }

    #[test]
    fn a_month_back_from_a_day_that_month_lacks_lands_on_the_28th() {
        let landed = sub_months(at((2023, 3, 31), (12, 0, 0)), 1);

        assert_eq!(landed, at((2023, 2, 28), (12, 0, 0)));
    }

    #[test]
    fn going_back_past_january_lands_in_the_year_before() {
        let landed = sub_months(at((2023, 1, 15), (0, 0, 0)), 2);

        assert_eq!(landed, at((2022, 11, 15), (0, 0, 0)));
    }
}
