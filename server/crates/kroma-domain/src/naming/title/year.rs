//! The year in a name, and which numbers are one.

use std::ops::{Range, RangeInclusive};

// Past the last, a number belongs to the title: "Blade Runner 2049".
const YEARS: RangeInclusive<u32> = 1900..=2040;

const DIGITS: usize = 4;

/// A year, and the bytes of the name that say it.
#[derive(Debug, PartialEq, Eq)]
pub(super) struct Year {
    pub(super) value: u32,
    pub(super) span: Range<usize>,
}

/// The `(YYYY)` of a name.
pub(super) fn in_parentheses(raw: &str) -> Option<Year> {
    raw.match_indices('(').find_map(|(at, _)| {
        let (inside, _) = raw[at + 1..].split_once(')')?;
        Some(Year {
            value: year(inside)?,
            span: at..at + DIGITS + 2,
        })
    })
}

/// Every year that stands alone in `name`.
pub(super) fn standing(name: &str) -> impl DoubleEndedIterator<Item = Year> + '_ {
    let bytes = name.as_bytes();
    let joins = |at: usize| bytes.get(at).is_some_and(u8::is_ascii_alphanumeric);
    (0..bytes.len())
        .map(|at| at..at + DIGITS)
        .filter(move |span| !(span.start > 0 && joins(span.start - 1)) && !joins(span.end))
        .filter_map(|span| {
            Some(Year {
                value: year(name.get(span.clone())?)?,
                span,
            })
        })
}

fn year(text: &str) -> Option<u32> {
    let year = text.parse().ok()?;
    (text.len() == DIGITS && YEARS.contains(&year)).then_some(year)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn years(name: &str) -> Vec<(usize, u32)> {
        standing(name)
            .map(|year| (year.span.start, year.value))
            .collect()
    }

    fn enclosed(name: &str) -> Option<(&str, u32)> {
        in_parentheses(name).map(|year| (&name[year.span], year.value))
    }

    #[test]
    fn a_year_stands_between_two_boundaries() {
        assert_eq!(years("The Matrix 1999"), [(11, 1999)]);
        assert_eq!(years("1999"), [(0, 1999)]);
        assert_eq!(years("1917 2019 1080p"), [(0, 1917), (5, 2019)]);
        assert_eq!(years("x1999 abc1999 1999def 19991"), []);
        assert_eq!(years("199"), []);
    }

    #[test]
    fn a_number_out_of_the_years_of_cinema_is_no_year() {
        assert_eq!(years("1899 1900 2040 2041"), [(5, 1900), (10, 2040)]);
        assert_eq!(enclosed("Movie (1850)"), None);
    }

    #[test]
    fn a_year_scan_never_splits_a_multibyte_character() {
        assert_eq!(years("12 émissions"), []);
        assert_eq!(years("10 話 1954"), [(7, 1954)]);
    }

    #[test]
    fn a_year_in_parentheses_fills_them() {
        assert_eq!(enclosed("Movie (2001) 4K"), Some(("(2001)", 2001)));
        assert_eq!(enclosed("Movie (US) (2001)"), Some(("(2001)", 2001)));
        assert_eq!(enclosed("Movie (02001)"), None);
        assert_eq!(enclosed("Movie (+201)"), None);
        assert_eq!(enclosed("Movie (2001"), None);
        assert_eq!(enclosed("Movie 2001"), None);
    }
}
