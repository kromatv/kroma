use super::*;

const TODAY: &str = "2026-07-16";
const MAX: i64 = kroma::db::MAX_SEARCH_DELAY_MS;

#[test]
fn a_just_aired_episode_is_retried_in_minutes() {
    assert_eq!(base_delay_ms(Some("2026-07-16"), TODAY), 15 * MINUTE);
    assert_eq!(base_delay_ms(Some("2026-07-15"), TODAY), 15 * MINUTE);
}

#[test]
fn the_delay_widens_with_the_age_of_the_air_date() {
    assert_eq!(base_delay_ms(Some("2026-07-12"), TODAY), HOUR);
    assert_eq!(base_delay_ms(Some("2026-07-01"), TODAY), 6 * HOUR);
    assert_eq!(base_delay_ms(Some("2026-01-01"), TODAY), DAY);
    assert_eq!(base_delay_ms(Some("2019-01-01"), TODAY), MAX);
}

#[test]
fn an_unaired_episode_sits_in_the_freshest_bucket() {
    // The caller gates unaired rows out of the pass entirely; if one gets
    // through it must not be treated as ancient.
    assert_eq!(base_delay_ms(Some("2026-08-01"), TODAY), 15 * MINUTE);
}

#[test]
fn a_row_without_an_air_date_is_treated_as_old() {
    assert_eq!(base_delay_ms(None, TODAY), MAX);
}

#[test]
fn a_malformed_date_does_not_panic() {
    assert_eq!(base_delay_ms(Some("nope"), TODAY), MAX);
    assert_eq!(base_delay_ms(Some("2026-13-01"), TODAY), MAX);
    assert_eq!(base_delay_ms(Some("2026-07-16"), "nope"), MAX);
}

#[test]
fn days_since_counts_across_a_month_and_a_leap_year() {
    assert_eq!(days_since(Some("2026-06-30"), "2026-07-16"), Some(16));
    assert_eq!(days_since(Some("2024-02-28"), "2024-03-01"), Some(2));
    assert_eq!(days_since(Some("2023-02-28"), "2023-03-01"), Some(1));
}

#[test]
fn the_buckets_are_ordered_and_never_exceed_the_cap() {
    let delays = [
        base_delay_ms(Some("2026-07-16"), TODAY),
        base_delay_ms(Some("2026-07-12"), TODAY),
        base_delay_ms(Some("2026-07-01"), TODAY),
        base_delay_ms(Some("2026-01-01"), TODAY),
        base_delay_ms(Some("2019-01-01"), TODAY),
    ];
    assert!(delays.windows(2).all(|w| w[0] < w[1]), "{delays:?}");
    assert!(delays.iter().all(|d| *d <= MAX));
}
