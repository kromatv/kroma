use kroma_domain::watching::Watching;
use kroma_domain::MaturityLevel;

use crate::failed_reads::library_with_a_started_episode;
use crate::imports::{add_plays, merge_states, NewPlay, Place};
use crate::testing::TempPool;
use crate::{create_kids_profile, NewKidsProfile, Pool, Result};

type Write = fn(&Pool) -> Result<()>;

const WRITES: &[(&str, &str, Write)] = &[
    ("a Kids profile", "users", |p| {
        let new = NewKidsProfile {
            username: "Lou",
            level: MaturityLevel::Seven,
            libraries: &kroma_domain::LibraryScope::All,
        };
        create_kids_profile(p, &new).map(drop)
    }),
    ("an imported play", "play_history", |p| {
        add_plays(p, "srv", &[played(Place::Title("e1"))]).map(drop)
    }),
    ("a play kept for its file", "import_held_plays", |p| {
        add_plays(p, "srv", &[played(Place::File("/later.mkv"))]).map(drop)
    }),
    ("a state kept for its file", "import_held_states", |p| {
        let seen = Watching {
            watched_at: Some(1),
            ..Watching::default()
        };
        merge_states(p, "u1", &[(Place::File("/later.mkv"), seen)]).map(drop)
    }),
];

fn played(place: Place<'static>) -> NewPlay<'static> {
    NewPlay {
        id: "p1",
        account: "u1",
        place,
        played_at: 1,
        duration_ms: None,
    }
}

fn library_with_an_import() -> TempPool {
    let pool = library_with_a_started_episode();
    pool.sql("INSERT INTO import_servers (id, importer, server, name) VALUES ('srv', 'plex', 'a', 'Home')");
    pool
}

#[test]
fn a_write_the_database_refuses_is_an_error_and_never_a_silent_loss() {
    for (what, table, write) in WRITES {
        let pool = library_with_an_import();
        write(&pool).unwrap_or_else(|e| panic!("{what} is not written to a sound database: {e}"));

        let full = library_with_an_import();
        full.sql(&format!(
            "CREATE TRIGGER full BEFORE INSERT ON {table} BEGIN SELECT RAISE(ABORT, 'full'); END"
        ));

        assert!(write(&full).is_err(), "{what}");
    }
}
