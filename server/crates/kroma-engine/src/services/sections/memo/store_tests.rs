use super::candidates::{Slot, CANDIDATES_FRESH_FOR_MS};
use super::{Inputs, Key, Recalled, Shelf, Stamp, FRESH_FOR_MS, KEPT_FOR_MS};
use crate::db::HomeActivity;
use crate::services::sections::context::PartOfDay;
use crate::services::sections::ArrangedHome;

fn inputs() -> Inputs {
    Inputs {
        catalog: 0,
        activity: HomeActivity {
            progress: (0, None),
            watched: (0, None),
            plays: (0, None),
            taste: None,
            vectors: None,
            listed: (0, None),
        },
        moved: 0,
        day: 0,
        part_of_day: PartOfDay::Morning,
        rows: ArrangedHome::default(),
        thresholds: crate::model::WatchThresholds::default(),
    }
}

pub(super) fn stamp(at_ms: i64) -> Stamp {
    Stamp {
        inputs: inputs(),
        at_ms,
    }
}

pub(super) fn recalled(shelf: &Shelf<u32>, stamp: &Stamp) -> (&'static str, Option<u32>) {
    match shelf.recall(&Key::new("ann", "en"), stamp) {
        Recalled::Fresh(value) => ("fresh", Some(value)),
        Recalled::Stale(held) if held.watched_past.is_some() => ("watched past", Some(held.value)),
        Recalled::Stale(held) => ("stale", Some(held.value)),
        Recalled::Missing(_) => ("missing", None),
    }
}

pub(super) fn kept_at_zero() -> Shelf<u32> {
    let shelf = Shelf::default();
    shelf.keep(Key::new("ann", "en"), stamp(0), 7);
    shelf
}

#[test]
fn an_entry_is_fresh_for_ten_minutes_then_stale_until_it_is_two_days_old() {
    let shelf = kept_at_zero();

    let fresh = recalled(&shelf, &stamp(FRESH_FOR_MS - 1));
    let stale = recalled(&shelf, &stamp(FRESH_FOR_MS));
    let gone = recalled(&shelf, &stamp(KEPT_FOR_MS));

    assert_eq!(fresh, ("fresh", Some(7)));
    assert_eq!(stale, ("stale", Some(7)));
    assert_eq!(gone, ("missing", None));
}

#[test]
fn an_entry_built_before_the_catalogue_moved_is_not_served() {
    let shelf = kept_at_zero();
    let moved = Stamp {
        inputs: Inputs {
            catalog: 1,
            ..inputs()
        },
        at_ms: 1,
    };

    assert_eq!(recalled(&shelf, &moved), ("missing", None));
}

#[test]
fn an_entry_built_before_the_viewer_watched_on_is_told_from_one_that_only_lags() {
    let shelf = kept_at_zero();
    let mut watched_on = stamp(1);
    watched_on.inputs.activity.progress = (1, Some("t".into()));

    assert_eq!(recalled(&shelf, &watched_on), ("watched past", Some(7)));
}

#[test]
fn an_entry_built_before_someone_else_played_is_served_stale() {
    let shelf = kept_at_zero();
    let played = Stamp {
        inputs: Inputs {
            activity: HomeActivity {
                plays: (1, Some(5)),
                ..inputs().activity
            },
            part_of_day: PartOfDay::Evening,
            ..inputs()
        },
        at_ms: 1,
    };

    assert_eq!(recalled(&shelf, &played), ("stale", Some(7)));
}

#[test]
fn an_entry_two_days_old_is_dropped_when_another_is_kept() {
    let shelf = kept_at_zero();

    shelf.keep(Key::new("bob", "en"), stamp(KEPT_FOR_MS), 8);

    let held = shelf.held.lock().unwrap();
    assert_eq!(held.len(), 1);
    assert!(held.contains_key(&Key::new("bob", "en")));
}

#[test]
fn the_shared_candidates_are_read_again_after_an_hour() {
    let slot: Slot<u32> = Slot::default();
    slot.keep(3, 0, 7);

    let fresh = slot.recall(3, CANDIDATES_FRESH_FOR_MS - 1);
    let expired = slot.recall(3, CANDIDATES_FRESH_FOR_MS);
    let moved = slot.recall(4, 1);

    assert_eq!(fresh, Some(7));
    assert_eq!(expired, None);
    assert_eq!(moved, None);
}
