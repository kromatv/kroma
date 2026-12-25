use chrono::{DateTime, NaiveDateTime, Utc};

use layout::read_as;
use relative::parse_relative;

mod layout;
mod relative;

const LAYOUTS: &[&str] = &[
    "yyyy-MM-ddTHH:mm:ss",
    "yyyy-MM-dd HH:mm:ss",
    "yyyy-MM-dd HH:mm",
    "yyyy-MM-dd",
    "dd-MM-yyyy HH:mm:ss",
    "dd-MM-yyyy HH:mm",
    "dd/MM/yyyy HH:mm:ss",
    "dd/MM/yyyy HH:mm",
    "dd/MM/yyyy",
    "MM/dd/yyyy HH:mm:ss",
    "MM/dd/yyyy",
    "dd.MM.yyyy HH:mm:ss",
    "dd.MM.yyyy HH:mm",
    "dd.MM.yyyy",
    "MMM dd yyyy, HH:mm",
    "MMM dd, yyyy",
    "dd MMM yyyy HH:mm:ss",
    "dd MMM yyyy",
];

// `dateparse`/`date`: each supplied .NET layout, then what `reltime` reads.
pub(super) fn date_parse(value: &str, layouts: &[String]) -> String {
    let now = Utc::now().naive_utc();
    layouts
        .iter()
        .find_map(|layout| read_as(value.trim(), layout, now))
        .map_or_else(|| reltime(value), to_rfc3339)
}

// `timeago`/`reltime`/`fuzzytime`: relative ("3 hours ago", "yesterday 14:02")
// and common absolute formats.
pub(super) fn reltime(value: &str) -> String {
    read(value.trim(), Utc::now().naive_utc()).map_or_else(|| value.to_string(), to_rfc3339)
}

/// The moment the `date` field of a release stands for. A definition writes
/// `now` when the page shows no date, which is no date either.
pub(crate) fn published_at(value: &str) -> Option<String> {
    let value = Some(value.trim()).filter(|value| *value != "now")?;
    read(value, Utc::now().naive_utc()).map(to_rfc3339)
}

fn read(v: &str, now: NaiveDateTime) -> Option<NaiveDateTime> {
    parse_relative(v, now)
        .or_else(|| parse_with_offset(v))
        .or_else(|| parse_timestamp(v))
        .or_else(|| parse_common(v, now))
}

// RFC 2822 (`Tue, 30 Jun 2026 11:19:47 +0000`, common in RSS/Torznab
// `pubDate`) and RFC 3339, both carrying a timezone offset.
fn parse_with_offset(v: &str) -> Option<NaiveDateTime> {
    DateTime::parse_from_rfc2822(v)
        .or_else(|_| DateTime::parse_from_rfc3339(v))
        .ok()
        .map(|dt| dt.naive_utc())
}

fn parse_timestamp(v: &str) -> Option<NaiveDateTime> {
    let seconds = Some(v).filter(|v| matches!(v.len(), 9 | 10))?;
    DateTime::from_timestamp(seconds.parse().ok()?, 0).map(|dt| dt.naive_utc())
}

fn parse_common(v: &str, now: NaiveDateTime) -> Option<NaiveDateTime> {
    let v = &without_replaced_offset(v);
    LAYOUTS.iter().find_map(|layout| {
        read_as(v, layout, now).or_else(|| read_as(v, &format!("{layout} zzz"), now))
    })
}

// A JSON tracker writes `2024-10-18T00:34:50.000Z`, which Json.NET gives as a
// date alone, so the offset a definition adds after it is the one that counts.
fn without_replaced_offset(v: &str) -> String {
    match v.split_once(' ') {
        Some((iso, offset)) if iso.get(10..11) == Some("T") => {
            format!("{} {offset}", iso.get(..19).unwrap_or(iso))
        }
        _ => v.to_string(),
    }
}

fn to_rfc3339(dt: NaiveDateTime) -> String {
    dt.and_utc().to_rfc3339()
}

#[cfg(test)]
mod tests;
