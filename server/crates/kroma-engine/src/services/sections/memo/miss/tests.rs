use super::super::store_tests::stamp;
use super::super::{Inputs, Key, Recalled, Shelf, KEPT_FOR_MS};
use super::Miss;
use crate::modules::Arrangement;
use crate::services::sections::ArrangedHome;

fn base() -> Inputs {
    stamp(0).inputs
}

fn missed(shelf: &Shelf<u32>, at_ms: i64) -> Option<Miss> {
    match shelf.recall(&Key::new("ann", "en"), &stamp(at_ms)) {
        Recalled::Missing(miss) => Some(miss),
        Recalled::Fresh(_) | Recalled::Stale(_) => None,
    }
}

#[test]
fn a_home_never_built_or_two_days_old_is_missed_as_unheld() {
    let empty = Shelf::default();
    let old = Shelf::default();
    old.keep(Key::new("ann", "en"), stamp(0), 7);

    let never = missed(&empty, 1);
    let expired = missed(&old, KEPT_FOR_MS);

    assert_eq!(never, Some(Miss::Unheld));
    assert_eq!(expired, Some(Miss::Unheld));
}

#[test]
fn a_resume_point_or_a_watched_mark_is_missed_as_watching() {
    let mut resumed = base();
    resumed.activity.progress = (1, Some("t".into()));
    let mut finished = base();
    finished.activity.watched = (1, Some("t".into()));

    assert_eq!(Miss::between(&base(), &resumed), Miss::Watching);
    assert_eq!(Miss::between(&base(), &finished), Miss::Watching);
}

#[test]
fn the_list_the_taste_or_a_reaction_is_missed_as_choosing() {
    let mut listed = base();
    listed.activity.listed = (1, Some("t".into()));
    let mut tasted = base();
    tasted.activity.taste = Some(1);
    let mut reacted = base();
    reacted.moved = 1;

    assert_eq!(Miss::between(&base(), &listed), Miss::Choosing);
    assert_eq!(Miss::between(&base(), &tasted), Miss::Choosing);
    assert_eq!(Miss::between(&base(), &reacted), Miss::Choosing);
}

#[test]
fn the_catalogue_alone_is_missed_as_catalogue_and_the_viewer_comes_first() {
    let catalogue = Inputs {
        catalog: 1,
        ..base()
    };
    let mut both = catalogue.clone();
    both.activity.progress = (1, Some("t".into()));

    assert_eq!(Miss::between(&base(), &catalogue), Miss::Catalogue);
    assert_eq!(Miss::between(&base(), &both), Miss::Watching);
}

#[test]
fn a_setting_alone_is_missed_as_settings() {
    let hidden = Inputs {
        rows: ArrangedHome(Arrangement {
            hidden: vec!["recent".into()],
            ..Arrangement::default()
        }),
        ..base()
    };

    assert_eq!(Miss::between(&base(), &hidden), Miss::Settings);
}

#[test]
fn every_miss_builds_what_it_is_given() {
    let misses = [
        Miss::Unheld,
        Miss::Watching,
        Miss::Choosing,
        Miss::Catalogue,
        Miss::Settings,
    ];

    let built: Vec<Option<usize>> = misses
        .iter()
        .enumerate()
        .map(|(n, miss)| miss.built(|| Some(n)))
        .collect();

    assert_eq!(built, vec![Some(0), Some(1), Some(2), Some(3), Some(4)]);
}
