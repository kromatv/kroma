use std::sync::LazyLock;

use chrono::{Duration, Months, NaiveDateTime, NaiveTime};
use regex::Regex;

use super::layout::read_as;

const TIMES: &[&str] = &[
    "HH:mm:ss",
    "HH:mm",
    "HH:mm:ss zzz",
    "HH:mm zzz",
    "hh:mm tt",
    "hh:mm tt zzz",
    "zzz",
];

static AGO: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?:(\d+)|a|an)\s*(sec|min|hour|day|week|month|year)").expect("a constant pattern")
});

pub(super) fn parse_relative(v: &str, now: NaiveDateTime) -> Option<NaiveDateTime> {
    let phrase = v.trim().to_lowercase();
    if matches!(phrase.as_str(), "just now" | "now") {
        return Some(now);
    }
    [("today", 0), ("yesterday", 1)]
        .into_iter()
        .find_map(|(name, days)| {
            let time = phrase.strip_prefix(name)?;
            at_time(now - Duration::days(days), time)
        })
        .or_else(|| some_time_ago(&phrase, now))
}

// `day` at the time a page writes after it: `, 14:02`, ` at 2:02 pm +01:00`.
fn at_time(day: NaiveDateTime, time: &str) -> Option<NaiveDateTime> {
    let time = time.trim_start_matches([' ', ',', '-']);
    let time = time.trim_prefix("at ").trim();
    if time.is_empty() {
        return Some(day.date().and_time(NaiveTime::MIN));
    }
    TIMES.iter().find_map(|layout| read_as(time, layout, day))
}

fn some_time_ago(phrase: &str, now: NaiveDateTime) -> Option<NaiveDateTime> {
    let caps = AGO.captures(phrase)?;
    let count = match caps.get(1) {
        Some(digits) => digits.as_str().parse().ok()?,
        None => 1,
    };
    go_back(now, count, &caps[2])
}

fn go_back(now: NaiveDateTime, count: u32, unit: &str) -> Option<NaiveDateTime> {
    let span = match unit {
        "sec" => Duration::seconds(count.into()),
        "min" => Duration::minutes(count.into()),
        "hour" => Duration::hours(count.into()),
        "day" => Duration::days(count.into()),
        "week" => Duration::weeks(count.into()),
        "month" => return now.checked_sub_months(Months::new(count)),
        _ => return now.checked_sub_months(Months::new(count.checked_mul(12)?)),
    };
    now.checked_sub_signed(span)
}

#[cfg(test)]
mod tests {
    use chrono::NaiveDate;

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
    fn today_and_yesterday_are_read_with_the_time_written_after_them() {
        reads("Today 14:02", at((2024, 3, 15), (14, 2, 0)));
        reads("Yesterday, 08:15:30", at((2024, 3, 14), (8, 15, 30)));
        reads("Today at 2:02 PM", at((2024, 3, 15), (14, 2, 0)));
        reads("Today 01:30 +02:00", at((2024, 3, 14), (23, 30, 0)));
        reads("Yesterday +00:00", at((2024, 3, 14), (0, 0, 0)));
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
    fn a_month_back_from_a_day_that_month_lacks_lands_on_its_last_day() {
        let landed = parse_relative("1 month ago", at((2024, 3, 31), (12, 0, 0)));

        assert_eq!(landed, Some(at((2024, 2, 29), (12, 0, 0))));
    }

    #[test]
    fn a_year_back_from_a_leap_day_lands_on_the_last_of_february() {
        let landed = parse_relative("1 year ago", at((2024, 2, 29), (12, 0, 0)));

        assert_eq!(landed, Some(at((2023, 2, 28), (12, 0, 0))));
    }

    #[test]
    fn going_back_past_january_lands_in_the_year_before() {
        let landed = parse_relative("2 months ago", at((2023, 1, 15), (0, 0, 0)));

        assert_eq!(landed, Some(at((2022, 11, 15), (0, 0, 0))));
    }

    #[test]
    fn a_count_that_reaches_past_the_first_date_is_not_a_date() {
        let now = at((2024, 3, 15), (12, 30, 45));

        let read = ["days", "weeks", "months", "years"]
            .map(|unit| parse_relative(&format!("4294967295 {unit} ago"), now));

        assert_eq!(read, [None; 4]);
    }

    #[test]
    fn a_count_too_large_to_read_is_not_a_date() {
        let now = at((2024, 3, 15), (12, 30, 45));

        assert_eq!(parse_relative("99999999999 seconds ago", now), None);
    }
}
