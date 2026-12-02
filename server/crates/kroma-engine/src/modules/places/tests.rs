use serde_json::json;

use super::*;
use crate::db::testing::TempPool;

fn store() -> (TempPool, Settings) {
    let pool = crate::db::testing::temp_pool("modplaces");
    let settings = Settings::load(&pool);
    (pool, settings)
}

fn arranged_as(order: &[&str], hidden: &[&str]) -> Arrangement {
    Arrangement {
        order: order.iter().map(|id| id.to_string()).collect(),
        hidden: hidden.iter().map(|id| id.to_string()).collect(),
    }
}

#[test]
fn a_place_nobody_arranged_keeps_every_module_in_the_order_they_came() {
    let (_pool, settings) = store();

    let kept = arrangement(&settings, "title.actions").arrange(vec!["b", "a"], |id| id);

    assert_eq!(kept, ["b", "a"]);
}

#[test]
fn the_modules_the_admin_ordered_come_first_and_the_others_keep_their_order() {
    let place = arranged_as(&["c", "a"], &[]);

    let kept = place.arrange(vec!["a", "b", "c", "a", "d"], |id| id);

    assert_eq!(kept, ["c", "a", "a", "b", "d"]);
}

#[test]
fn a_hidden_module_adds_nothing_and_an_unknown_one_changes_nothing() {
    let place = arranged_as(&["gone", "b"], &["a", "also.gone"]);

    let kept = place.arrange(vec!["a", "b", "c"], |id| id);

    assert_eq!(kept, ["b", "c"]);
}

#[test]
fn items_of_several_places_follow_their_own_place() {
    let places = Arrangements::from([
        ("title.actions".to_string(), arranged_as(&["b"], &[])),
        ("episode.actions".to_string(), arranged_as(&[], &["b"])),
    ]);
    let items = vec![
        ("title.actions", "a"),
        ("episode.actions", "a"),
        ("title.actions", "b"),
        ("episode.actions", "b"),
        ("requests.detail", "b"),
    ];

    let kept = arrange_places(items, &places, |&(place, module)| (place, module));

    assert_eq!(
        kept,
        [
            ("title.actions", "b"),
            ("title.actions", "a"),
            ("episode.actions", "a"),
            ("requests.detail", "b"),
        ]
    );
}

#[test]
fn an_arrangement_round_trips_and_a_default_place_is_not_kept() {
    let (pool, settings) = store();
    let places = Arrangements::from([
        ("home-row".to_string(), arranged_as(&["b", "a"], &["c"])),
        ("title.actions".to_string(), Arrangement::default()),
    ]);

    set_arrangements(&settings, &pool, &places);

    assert_eq!(arrangement(&settings, "home-row"), arranged_as(&["b", "a"], &["c"]));
    assert_eq!(settings.get(PLACES_KEY).as_object().map(|all| all.len()), Some(1));
}

#[test]
fn a_blob_written_by_hand_is_read_leniently() {
    let (pool, settings) = store();
    settings.update_json(&pool, PLACES_KEY, |_| {
        json!({
            "home-row": { "order": ["a", 3, "b"], "hidden": "c" },
            "title.actions": "not an arrangement",
        })
    });

    let read = arrangements(&settings);

    assert_eq!(read["home-row"], arranged_as(&["a", "b"], &[]));
    assert_eq!(read["title.actions"], Arrangement::default());
}

#[test]
fn a_blob_that_is_not_an_object_reads_as_nothing_arranged() {
    let (pool, settings) = store();
    settings.update_json(&pool, PLACES_KEY, |_| json!(["home-row"]));

    assert!(arrangements(&settings).is_empty());
}

#[test]
fn a_module_is_placed_only_where_the_admin_moved_or_hid_it() {
    let places = Arrangements::from([
        ("home-row".to_string(), arranged_as(&["b", "a"], &[])),
        ("title.actions".to_string(), arranged_as(&[], &["a"])),
        ("requests.detail".to_string(), arranged_as(&["b"], &[])),
    ]);

    let placed = placings(&places, "a");

    assert_eq!(
        placed,
        BTreeMap::from([
            ("home-row".to_string(), Placing { rank: Some(1), hidden: false }),
            ("title.actions".to_string(), Placing { rank: None, hidden: true }),
        ])
    );
}
