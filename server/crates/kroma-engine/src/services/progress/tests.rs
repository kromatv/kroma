use kroma_domain::Permission;

use super::*;
use crate::db::testing::TempPool;

const REFUSE_WRITES: &str =
    "CREATE TRIGGER refuse BEFORE INSERT ON progress BEGIN SELECT RAISE(ABORT, 'refused'); END";

const COUNT_WRITES: &str = "CREATE TABLE writes (n INTEGER NOT NULL); INSERT INTO writes VALUES (0); \
     CREATE TRIGGER count_inserts AFTER INSERT ON progress BEGIN UPDATE writes SET n = n + 1; END; \
     CREATE TRIGGER count_updates AFTER UPDATE ON progress BEGIN UPDATE writes SET n = n + 1; END;";

const CREDITS_AT_70S: ItemMarks = ItemMarks {
    runtime_ms: None,
    credits_ms: Some(70_000),
};

struct World {
    pool: TempPool,
    writer: Arc<ProgressWriter>,
    user: String,
}

fn world() -> World {
    let pool = crate::db::testing::temp_pool("progress-writer");
    let user = crate::db::create_user(&pool, "ana@test.dev", "Ana", "h", &[Permission::Playback]);
    pool.sql(
        "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','movie','/x','t'); \
             INSERT INTO items (id,kind,title,container,library,added_at) \
             VALUES ('m1','movie','Dune','mkv','lib','t');",
    );
    let writer = Arc::new(ProgressWriter::new((*pool).clone()));
    World {
        pool,
        writer,
        user: user.unwrap().id,
    }
}

impl World {
    fn reported(&self, position_ms: i64) -> Reported {
        Reported {
            user_id: self.user.clone(),
            item_id: "m1".into(),
            position_ms,
            duration_ms: Some(100_000),
        }
    }

    fn save(&self, position_ms: i64) -> bool {
        self.writer
            .save(self.reported(position_ms), ItemMarks::default(), 90)
    }

    fn read(&self) -> Option<i64> {
        let entry = self
            .writer
            .read((&self.user, "m1"), WatchThresholds::default());
        entry.unwrap().map(|entry| entry.position_ms)
    }

    fn stored(&self) -> Option<i64> {
        self.number("SELECT MAX(position_ms) FROM progress WHERE item_id = 'm1'")
    }

    fn number(&self, sql: &str) -> Option<i64> {
        self.pool.value(sql, []).unwrap()
    }

    fn run(&self, sql: &str) {
        self.pool.get().unwrap().execute_batch(sql).unwrap();
    }
}

#[test]
fn two_saves_of_one_item_are_written_once_with_the_latest_position() {
    let world = world();
    world.run(COUNT_WRITES);
    world.save(1_000);
    world.save(2_000);

    world.writer.flush().unwrap();

    assert_eq!(world.stored(), Some(2_000));
    assert_eq!(world.number("SELECT n FROM writes"), Some(1));
}

#[test]
fn a_save_not_yet_written_is_what_a_read_returns() {
    let world = world();
    world.save(30_000);

    let read = world.read();

    assert_eq!((read, world.stored()), (Some(30_000), None));
}

#[test]
fn a_removal_lands_after_the_save_made_before_it_and_stays_removed() {
    let world = world();
    world.save(30_000);

    let removed = world.writer.after_pending(|| {
        crate::db::delete_progress(&world.pool, &world.user, "m1")
    });
    world.writer.flush().unwrap();

    assert!(removed.is_ok());
    assert_eq!((world.read(), world.stored()), (None, None));
    let removals = "SELECT COUNT(*) FROM watch_removals WHERE kind = 'resume'";
    assert_eq!(world.number(removals), Some(1));
}

#[test]
fn a_failed_drain_keeps_its_save_until_a_newer_one_is_written() {
    let world = world();
    world.run(REFUSE_WRITES);
    world.save(1_000);
    let refused = world.writer.flush();
    world.save(2_000);
    world.run("DROP TRIGGER refuse");

    world.writer.flush().unwrap();

    assert!(refused.is_err());
    assert_eq!(world.stored(), Some(2_000));
}

#[test]
fn a_finished_save_flags_the_item_watched_once_written() {
    let world = world();
    world.save(95_000);

    world.writer.flush().unwrap();

    let watched = crate::db::list_watched(&world.pool, &world.user).unwrap();
    assert_eq!(watched, ["m1"]);
}

#[test]
fn a_save_past_the_played_threshold_finishes_the_item() {
    let world = world();

    let verdicts = [80_000, 91_000].map(|position_ms| world.save(position_ms));

    assert_eq!(verdicts, [false, true]);
}

#[test]
fn a_save_into_the_cached_credits_finishes_the_item_below_the_threshold() {
    let world = world();
    world.writer.remember_marks("m1", CREDITS_AT_70S);
    let marks = world.writer.cached_marks("m1").unwrap_or_default();
    let finishes = |position_ms| world.writer.save(world.reported(position_ms), marks, 90);

    let verdicts = [69_000, 70_000].map(finishes);

    assert_eq!(verdicts, [false, true]);
}

#[test]
fn a_player_that_reports_no_duration_borrows_the_cached_runtime() {
    let world = world();
    let marks = ItemMarks {
        runtime_ms: Some(100_000),
        credits_ms: None,
    };
    world.writer.remember_marks("m1", marks);
    let reported = Reported {
        duration_ms: None,
        ..world.reported(95_000)
    };

    let finished = world.writer.save(
        reported,
        world.writer.cached_marks("m1").unwrap_or_default(),
        90,
    );

    assert!(finished);
}

#[tokio::test(start_paused = true)]
async fn the_writer_drains_a_save_as_it_arrives_and_tries_a_refused_one_until_it_is_taken() {
    let world = world();
    Arc::clone(&world.writer).spawn_writer();
    let seen = || (world.read(), world.stored());

    world.save(30_000);
    tokio::time::sleep(FIRST_RETRY).await;
    let first = seen();
    world.run(REFUSE_WRITES);
    world.save(60_000);
    tokio::time::sleep(FIRST_RETRY * 2).await;
    let refused = seen();
    world.run("DROP TRIGGER refuse");
    tokio::time::sleep(LAST_RETRY).await;

    assert_eq!(first, (Some(30_000), Some(30_000)));
    assert_eq!(refused, (Some(60_000), Some(30_000)));
    assert_eq!(seen(), (Some(60_000), Some(60_000)));
}
