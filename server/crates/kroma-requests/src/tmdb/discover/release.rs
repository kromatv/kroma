use super::super::certifications::{Certifications, CountryEntry};
use super::ymd;

// TMDB release types we key on for a movie's home-availability date.
const REL_THEATRICAL: u32 = 3;
const REL_DIGITAL: u32 = 4;
const REL_PHYSICAL: u32 = 5;

#[derive(Debug, Default, PartialEq, Eq)]
pub(super) struct MovieDates {
    pub(super) available: Option<String>,
    pub(super) home: Option<String>,
    pub(super) cinema: Option<String>,
}

// Reads the US window (most complete for digital) and falls back to any
// country. All dates normalized to `YYYY-MM-DD`.
pub(super) fn movie_dates(rated: Option<&Certifications>, basic: Option<&str>) -> MovieDates {
    let results = rated.map(|r| r.results.as_slice()).unwrap_or_default();
    let block = results
        .iter()
        .find(|c| c.country == "US")
        .or_else(|| results.first());
    let basic = basic.and_then(ymd);
    let theatrical = block.and_then(|b| typed_release(b, REL_THEATRICAL));
    let home = block
        .and_then(|b| typed_release(b, REL_DIGITAL))
        .or_else(|| block.and_then(|b| typed_release(b, REL_PHYSICAL)));
    MovieDates {
        available: home
            .clone()
            .or_else(|| theatrical.clone())
            .or_else(|| basic.clone()),
        home,
        cinema: theatrical.or(basic),
    }
}

fn typed_release(block: &CountryEntry, want: u32) -> Option<String> {
    block
        .release_dates
        .iter()
        .find(|d| d.kind == want)
        .and_then(|d| d.release_date.as_deref())
        .and_then(ymd)
}
