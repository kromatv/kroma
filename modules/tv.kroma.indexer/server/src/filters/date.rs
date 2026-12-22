use chrono::{DateTime, Local, NaiveDate, NaiveDateTime, NaiveTime};

use layout::go_layout_to_chrono;
use relative::parse_relative;

mod layout;
mod relative;

const FORMATS: &[&str] = &[
    "%Y-%m-%dT%H:%M:%S",
    "%Y-%m-%d %H:%M:%S",
    "%Y-%m-%d %H:%M",
    "%Y-%m-%d",
    "%d-%m-%Y %H:%M:%S",
    "%d-%m-%Y %H:%M",
    "%d/%m/%Y %H:%M:%S",
    "%d/%m/%Y %H:%M",
    "%d/%m/%Y",
    "%m/%d/%Y %H:%M:%S",
    "%m/%d/%Y",
    "%d.%m.%Y %H:%M:%S",
    "%d.%m.%Y",
    "%b %d %Y, %H:%M",
    "%b %d, %Y",
    "%d %b %Y %H:%M:%S",
    "%d %b %Y",
    "%B %d, %Y",
];

// `dateparse`/`date`: try each supplied Go layout, then a set of common
// formats, then relative parsing.
pub(super) fn date_parse(value: &str, layouts: &[String]) -> String {
    let v = value.trim();
    layouts
        .iter()
        .find_map(|layout| parse_as(v, &go_layout_to_chrono(layout)))
        .map_or_else(|| reltime(value), to_rfc3339)
}

// `timeago`/`reltime`/`fuzzytime`: relative ("3 hours ago", "yesterday") and
// common absolute formats.
pub(super) fn reltime(value: &str) -> String {
    parse_fuzzy(value.trim()).map_or_else(|| value.to_string(), to_rfc3339)
}

fn parse_fuzzy(v: &str) -> Option<NaiveDateTime> {
    parse_relative(v, Local::now().naive_local())
        .or_else(|| parse_with_offset(v))
        .or_else(|| FORMATS.iter().find_map(|format| parse_as(v, format)))
}

// RFC 2822 (`Tue, 30 Jun 2026 11:19:47 +0000`, common in RSS/Torznab
// `pubDate`) and RFC 3339, both carrying a timezone offset.
fn parse_with_offset(v: &str) -> Option<NaiveDateTime> {
    DateTime::parse_from_rfc2822(v)
        .or_else(|_| DateTime::parse_from_rfc3339(v))
        .ok()
        .map(|dt| dt.naive_utc())
}

fn parse_as(v: &str, format: &str) -> Option<NaiveDateTime> {
    NaiveDateTime::parse_from_str(v, format)
        .or_else(|_| NaiveDate::parse_from_str(v, format).map(|d| d.and_time(NaiveTime::MIN)))
        .ok()
}

fn to_rfc3339(dt: NaiveDateTime) -> String {
    dt.and_utc().to_rfc3339()
}

#[cfg(test)]
mod tests {
    use crate::filters::tests::{f, run};

    #[test]
    fn date_absolute_and_layout() {
        // ISO absolute via the fuzzy format table.
        let out = run("2023-05-01 12:30:00", &[f("timeago", &[])]);
        assert!(out.starts_with("2023-05-01T12:30:00"), "got {out}");
        // Explicit Go layout.
        let out = run("01/05/2023", &[f("dateparse", &["02/01/2006"])]);
        assert!(out.starts_with("2023-05-01"), "got {out}");
    }

    #[test]
    fn date_relative_is_parseable() {
        // Relative dates resolve against "now"; just assert we produced an
        // RFC-3339-looking timestamp rather than the literal input.
        let out = run("3 days ago", &[f("timeago", &[])]);
        assert!(out.contains('T') && out.len() >= 19, "got {out}");
        let out = run("just now", &[f("reltime", &[])]);
        assert!(out.contains('T'), "got {out}");
    }

    #[test]
    fn a_date_only_value_parses_to_midnight() {
        let out = run("2023-05-01", &[f("timeago", &[])]);
        assert!(out.starts_with("2023-05-01T00:00:00"), "got {out}");
        let out = run("15/03/2024", &[f("dateparse", &["02/01/2006"])]);
        assert!(out.starts_with("2024-03-15T00:00:00"), "got {out}");
    }

    #[test]
    fn relative_dates_reach_back_by_month_and_year() {
        use chrono::Datelike;
        let now = chrono::Local::now().naive_local();
        let out = run("2 years ago", &[f("timeago", &[])]);
        assert!(
            out.starts_with(&format!("{}-", now.year() - 2)),
            "got {out}"
        );
        let out = run("a month ago", &[f("timeago", &[])]);
        assert!(out.contains('T') && out.len() >= 19, "got {out}");
        assert_eq!(run("whenever", &[f("timeago", &[])]), "whenever");
    }

    #[test]
    fn dateparse_datetime_layout_and_unparseable_fallback() {
        // A full datetime Go layout parses date + time.
        let out = run(
            "2023-05-01 14:30:00",
            &[f("dateparse", &["2006-01-02 15:04:05"])],
        );
        assert!(out.starts_with("2023-05-01T14:30:00"), "got {out}");
        // Nothing matches -> the original text is returned verbatim.
        assert_eq!(
            run("total garbage", &[f("dateparse", &["2006"])]),
            "total garbage"
        );
    }

    #[test]
    fn reltime_parses_rfc2822_and_rfc3339_and_keeps_unparseable() {
        // RFC 2822 (RSS/Torznab pubDate) normalises to UTC RFC 3339.
        let out = run("Tue, 30 Jun 2026 11:19:47 +0000", &[f("reltime", &[])]);
        assert!(out.starts_with("2026-06-30T11:19:47"), "got {out}");
        // RFC 3339 with an offset is shifted to UTC.
        let out = run("2026-06-30T11:19:47+02:00", &[f("timeago", &[])]);
        assert!(out.starts_with("2026-06-30T09:19:47"), "got {out}");
        // A string that is not a date at all is returned unchanged.
        assert_eq!(
            run("hello world foobar", &[f("reltime", &[])]),
            "hello world foobar"
        );
    }

    #[test]
    fn dateparse_with_a_non_ascii_layout_falls_back_instead_of_panicking() {
        assert_eq!(
            run("pas une date", &[f("dateparse", &["02 января 2006"])]),
            "pas une date"
        );
    }
}
