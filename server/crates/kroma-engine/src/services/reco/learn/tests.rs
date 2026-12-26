use super::*;
use crate::db::TitleFacts;
use crate::services::reco::catalog::test_support::film;

const NOW: i64 = 20_000 * DAY;

#[test]
fn every_signal_has_its_own_place_in_a_reading() {
    let places: Vec<usize> = SIGNALS
        .iter()
        .map(|(signal, _, _)| *signal as usize)
        .collect();

    assert_eq!(places, (0..SIGNALS.len()).collect::<Vec<_>>());
}

#[test]
fn who_asked_for_a_title_before_that_day_is_read_off_the_requests() {
    let provided = |id: &str, tmdb| TitleFacts {
        tmdb_id: Some(tmdb),
        ..film(id, &[], &[], "")
    };
    let catalog = Catalog::build(vec![
        provided("mine", 1),
        provided("theirs", 2),
        provided("later", 3),
    ]);
    let by = |user: &str, tmdb_id, at| Asked {
        user_id: user.into(),
        show: false,
        tmdb_id,
        at,
    };
    let asked = [
        by("bob", 1, 10),
        by("ana", 1, 20),
        by("bob", 1, 30),
        by("bob", 2, 10),
        by("ana", 3, 50),
        by("ana", 9, 1),
    ];

    let told = asked_before(&catalog, &asked, ("ana", 50));

    assert_eq!(
        told,
        [("mine".to_string(), true), ("theirs".to_string(), false)].into()
    );
}

#[test]
fn the_days_a_title_was_shown_are_counted_up_to_the_day_before() {
    let on = |user: &str, title: &str, day| ForYouShown {
        user_id: user.into(),
        title_id: title.into(),
        day,
    };
    let shown = [
        on("ana", "a", 19_998),
        on("ana", "a", 19_999),
        on("ana", "a", 20_000),
        on("bob", "a", 19_990),
        on("ana", "b", 20_000),
    ];

    assert_eq!(
        shown_before(&shown, ("ana", NOW + 60)),
        [("a".to_string(), 2)].into()
    );
}
