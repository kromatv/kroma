use chrono::format::{parse, Parsed, StrftimeItems};
use chrono::{Datelike, Duration, Months, NaiveDate, NaiveDateTime, NaiveTime};

/// The UTC moment `value` stands for in a .NET layout (`dd.MM.yyyy HH:mm zzz`),
/// what the layout leaves out being taken from `now`.
pub(super) fn read_as(value: &str, layout: &str, now: NaiveDateTime) -> Option<NaiveDateTime> {
    let mut parsed = Parsed::new();
    parse(&mut parsed, value, StrftimeItems::new(&strftime(layout))).ok()?;
    let local = date_of(&mut parsed, now)?.and_time(time_of(&mut parsed)?);
    local.checked_sub_signed(Duration::seconds(
        parsed.offset().unwrap_or_default().into(),
    ))
}

fn date_of(parsed: &mut Parsed, now: NaiveDateTime) -> Option<NaiveDate> {
    if parsed.month().is_none() && parsed.day().is_none() {
        return Some(now.date());
    }
    if parsed.year().is_some() || parsed.year_mod_100().is_some() {
        return parsed.to_naive_date().ok();
    }
    parsed.set_year(now.year().into()).ok()?;
    let this_year = parsed.to_naive_date().ok()?;
    if this_year > now.date() + Duration::days(1) {
        return this_year.checked_sub_months(Months::new(12));
    }
    Some(this_year)
}

fn time_of(parsed: &mut Parsed) -> Option<NaiveTime> {
    if parsed.hour_mod_12().is_none() {
        return Some(NaiveTime::MIN);
    }
    if parsed.minute().is_none() {
        parsed.set_minute(0).ok()?;
    }
    parsed.to_naive_time().ok()
}

// A letter of a .NET layout, what it stands for written once or twice, and
// written more often.
const SPECIFIERS: &[(char, &str, &str)] = &[
    ('y', "%y", "%Y"),
    ('M', "%m", "%B"),
    ('d', "%d", "%A"),
    ('H', "%H", "%H"),
    ('h', "%I", "%I"),
    ('m', "%M", "%M"),
    ('s', "%S", "%S"),
    ('t', "%p", "%p"),
    ('z', "%#z", "%#z"),
];

fn strftime(layout: &str) -> String {
    let mut out = String::new();
    let mut rest = layout;
    while let Some(letter) = rest.chars().next() {
        let after = rest.trim_start_matches(letter);
        let run = &rest[..rest.len() - after.len()];
        let specifier = SPECIFIERS
            .iter()
            .find(|(named, ..)| *named == letter)
            .map(|(_, short, long)| if run.len() <= 2 { short } else { long });
        out.push_str(specifier.unwrap_or(&run));
        rest = after;
    }
    out
}
