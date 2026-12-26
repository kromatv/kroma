use super::*;
use crate::db::TitleFacts;
use crate::services::reco::catalog::test_support::film;
use crate::services::reco::Catalog;

const DAY: i64 = 86_400;

fn on(year: i32, month: Month, day: u8) -> i64 {
    Date::from_calendar_date(year, month, day)
        .unwrap()
        .midnight()
        .assume_utc()
        .unix_timestamp()
}

fn tagged(genres: &[u32], keyword: &str) -> Catalog {
    Catalog::build(vec![TitleFacts {
        keywords: vec![keyword.into()],
        ..film("t", genres, &[], "")
    }])
}

#[test]
fn a_christmas_film_suits_the_weeks_around_it_and_no_other_time() {
    let catalog = tagged(&[], "Very Merry Christmas");
    let film = catalog.get("t").unwrap();

    let fits = [
        (Month::November, 24),
        (Month::November, 25),
        (Month::December, 31),
        (Month::January, 1),
        (Month::July, 14),
    ]
    .map(|(month, day)| fits(film, on(2026, month, day)));

    assert_eq!(fits, [-1.0, 1.0, 1.0, -1.0, -1.0]);
}

#[test]
fn october_is_for_halloween_first_then_for_horror() {
    let halloween = tagged(&[HORROR], "halloween night");
    let horror = tagged(&[HORROR], "haunted house");
    let october = on(2026, Month::October, 20);

    assert_eq!(fits(halloween.get("t").unwrap(), october), 1.0);
    assert_eq!(fits(horror.get("t").unwrap(), october), 0.5);
    assert_eq!(fits(horror.get("t").unwrap(), october + 20 * DAY), 0.0);
}

#[test]
fn romance_suits_the_days_up_to_valentine() {
    let catalog = tagged(&[ROMANCE], "paris");
    let film = catalog.get("t").unwrap();

    assert_eq!(fits(film, on(2026, Month::February, 14)), 0.5);
    assert_eq!(fits(film, on(2026, Month::February, 15)), 0.0);
    assert_eq!(fits(film, on(2026, Month::May, 14)), 0.0);
}

#[test]
fn a_day_no_calendar_holds_suits_nothing() {
    let catalog = tagged(&[], "christmas");

    assert_eq!(fits(catalog.get("t").unwrap(), i64::MAX), 0.0);
}
