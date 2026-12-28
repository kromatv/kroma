use kroma_domain::together::{Opening, Turn, Watcher};

use super::*;
use crate::testing::{temp_pool, TempPool};

const T0: i64 = 1_766_230_000_000;

fn room_id(id: &str) -> RoomId {
    RoomId::try_from(id.to_string()).unwrap()
}

fn ana() -> Watcher {
    Watcher {
        user_id: "u-1".into(),
        name: "Ana".into(),
        avatar_url: None,
        kids: false,
    }
}

fn opened(pool: &Pool, id: &str) {
    let by = ana();
    let opening = Opening {
        by: &by,
        item_id: "a1b2c3",
        position_ms: 0,
        invite: &[],
    };
    open(pool, &KeptRoom::open(room_id(id), &opening, T0).unwrap()).unwrap();
}

fn pool_with_rooms(ids: &[&str]) -> TempPool {
    let pool = temp_pool("together-rooms");
    for id in ids {
        opened(&pool, id);
    }
    pool
}

#[test]
fn a_room_that_opened_is_found_for_its_turn() {
    let pool = pool_with_rooms(&["r-7"]);

    let item = on_room(&pool, &room_id("r-7"), |room| room.item_id.clone()).unwrap();

    assert_eq!(item.as_deref(), Some("a1b2c3"));
}

#[test]
fn a_turn_on_a_room_nobody_opened_finds_nothing() {
    let pool = pool_with_rooms(&["r-7"]);

    let item = on_room(&pool, &room_id("r-8"), |room| room.item_id.clone()).unwrap();

    assert_eq!(item, None);
}

#[test]
fn a_room_its_turn_ended_is_forgotten() {
    let pool = pool_with_rooms(&["r-7"]);
    let leave = |room: &mut KeptRoom| Turn::new(room, T0).leave("u-1", None);

    on_room(&pool, &room_id("r-7"), leave).unwrap();

    let again = on_room(&pool, &room_id("r-7"), |room| room.phase).unwrap();
    assert_eq!(again, None);
}

#[test]
fn a_turn_on_every_room_reaches_each_one() {
    let pool = pool_with_rooms(&["r-7", "r-8"]);

    let mut ids = on_every_room(&pool, |room| room.id.as_str().to_owned()).unwrap();

    ids.sort();
    assert_eq!(ids, ["r-7", "r-8"]);
}

#[test]
fn a_room_changed_on_every_turn_is_stored_as_it_stands() {
    let pool = pool_with_rooms(&["r-7"]);
    let leave = |room: &mut KeptRoom| Turn::new(room, T0).leave("u-1", None);

    on_every_room(&pool, leave).unwrap();

    assert!(on_every_room(&pool, |room| room.phase).unwrap().is_empty());
}

#[test]
fn a_turn_that_cannot_be_kept_is_an_error_and_changes_no_room() {
    let pool = pool_with_rooms(&["r-7"]);
    pool.sql(
        "CREATE TRIGGER full BEFORE INSERT ON together_rooms \
         BEGIN SELECT RAISE(ABORT, 'full'); END",
    );

    let turned = on_every_room(&pool, |room| room.item_id = "d4e5f6".into());

    assert!(turned.is_err());
    let playing = on_every_room(&pool, |room| room.item_id.clone()).unwrap();
    assert_eq!(playing, ["a1b2c3"]);
}

#[test]
fn a_turn_that_changes_no_room_waits_for_no_write() {
    let pool = pool_with_rooms(&["r-7"]);
    let writer = pool.get().unwrap();
    writer.execute_batch("BEGIN IMMEDIATE").unwrap();

    let phases = on_every_room(&pool, |room| room.phase).unwrap();

    assert_eq!(phases, [RoomPhase::Playing]);
}

#[test]
fn a_turn_that_changed_one_room_answers_for_every_room_and_leaves_the_others() {
    let pool = pool_with_rooms(&["r-7", "r-8"]);
    let empty_the_first = |room: &mut KeptRoom| {
        if room.id.as_str() == "r-7" {
            Turn::new(room, T0).leave("u-1", None).unwrap();
        }
        (room.id.as_str().to_owned(), room.phase)
    };

    let mut answered = on_every_room(&pool, empty_the_first).unwrap();

    answered.sort_by(|a, b| a.0.cmp(&b.0));
    let left = on_every_room(&pool, |room| room.id.as_str().to_owned()).unwrap();
    assert_eq!(
        answered,
        [("r-7".to_owned(), RoomPhase::Ended), ("r-8".to_owned(), RoomPhase::Playing)]
    );
    assert_eq!(left, ["r-8"]);
}
