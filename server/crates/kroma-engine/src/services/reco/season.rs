//! What a title has to do with the time of year.

use time::{Date, Month, OffsetDateTime};

use super::catalog::Title;
use super::genre::{HORROR, ROMANCE};

const CHRISTMAS: [&str; 3] = ["christmas", "santa claus", "new year's eve"];
const HALLOWEEN: [&str; 2] = ["halloween", "trick or treat"];
const HORROR_IN_OCTOBER: f32 = 0.5;
const ROMANCE_FOR_VALENTINE: f32 = 0.5;

/// How well `title` suits the day `now` (Unix seconds) falls on, on -1..1: 1
/// for a Christmas film in December, -1 for the same film in July, 0 for one
/// that has nothing to do with any season.
pub fn fits(title: &Title, now: i64) -> f32 {
    let Ok(at) = OffsetDateTime::from_unix_timestamp(now) else {
        return 0.0;
    };
    let today = at.date();
    if says(title, &CHRISTMAS) {
        return if is_christmas_time(today) { 1.0 } else { -1.0 };
    }
    match today.month() {
        Month::October if says(title, &HALLOWEEN) => 1.0,
        Month::October if title.has_genre(HORROR) => HORROR_IN_OCTOBER,
        Month::February if today.day() <= 14 && title.has_genre(ROMANCE) => ROMANCE_FOR_VALENTINE,
        _ => 0.0,
    }
}

fn is_christmas_time(today: Date) -> bool {
    match today.month() {
        Month::November => today.day() >= 25,
        Month::December => true,
        _ => false,
    }
}

fn says(title: &Title, words: &[&str]) -> bool {
    title.facts.keywords.iter().any(|keyword| {
        let keyword = keyword.to_lowercase();
        words.iter().any(|word| keyword.contains(word))
    })
}

#[cfg(test)]
mod tests;
