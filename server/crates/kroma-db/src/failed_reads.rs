use kroma_domain::{NotificationEvent, NotificationSpec, WatchThresholds};

use crate::notifications::{StoredNotification, TypeDefault};
use crate::testing::{temp_pool, TempPool};
use crate::{
    add_to_list, consume_invite, continue_watching, continue_watching_ids, file_chapters,
    file_cast, file_songs, following_episodes, get_shows_by_ids, get_suggestion, history_since, hydratable_ids, imports,
    is_kids_profile, item_libraries, items_by_ids, mark_finished, markers_for_item,
    notifications, people_found, phrase_vector, pipeline, previous_run_failed,
    profile_maturity, prune_wanted, reactions, session_device_id,
    show_ids_for, show_progress, show_progress_one, sign_in_means, title_edits, title_rules,
    translations, up_next_episode, upsert_progress, user_pin_hash, vector_dim, Phrase, Pool,
    Result,
};

type Read = fn(&Pool) -> Result<()>;

const READS: &[(&str, &str, Read)] = &[
    ("the PIN hash", "users", |p| {
        user_pin_hash(p, "u1").map(drop)
    }),
    ("an invitation", "invites", |p| {
        consume_invite(p, "t").map(drop)
    }),
    ("a session's device", "sessions", |p| {
        session_device_id(p, "t").map(drop)
    }),
    ("the profile's ceiling", "users", |p| {
        profile_maturity(p, "u1").map(drop)
    }),
    ("a Kids profile", "users", |p| {
        is_kids_profile(p, "u1").map(drop)
    }),
    ("the switches", "notification_prefs", |p| {
        Ok(notifications::prefs(&*p.get()?, "u1").map(drop)?)
    }),
    ("the requested titles", "requests", |p| {
        Ok(notifications::requested_titles(&*p.get()?, &["r1"]).map(drop)?)
    }),
    ("the title rules", "profile_title_rules", |p| {
        title_rules::title_rules(p, "u1").map(drop)
    }),
    ("a file's chapters", "file_chapters", |p| {
        file_chapters(p, "f1").map(drop)
    }),
    ("a file's cast", "file_cast", |p| file_cast(p, "f1").map(drop)),
    ("a file's songs", "file_songs", |p| file_songs(p, "f1").map(drop)),
    ("an item's file", "files", |p| {
        items_by_ids(p, &["e1"]).map(drop)
    }),
    ("an item's loudness", "audio_analysis", |p| {
        items_by_ids(p, &["e1"]).map(drop)
    }),
    ("an item's markers", "markers", |p| {
        items_by_ids(p, &["e1"]).map(drop)
    }),
    ("an item", "items", |p| items_by_ids(p, &["e1"]).map(drop)),
    ("the items of files", "files", |p| {
        imports::items_by_file(p, &["/e1.mkv"]).map(drop)
    }),
    ("the titles of items", "items", |p| {
        pipeline::item_titles(p, &["e1".into()]).map(drop)
    }),
    ("the libraries of items", "items", |p| {
        item_libraries(p, &["e1".into()]).map(drop)
    }),
    ("the shows of items", "items", |p| {
        show_ids_for(p, &["e1"]).map(drop)
    }),
    ("what a row can show", "items", |p| {
        hydratable_ids(p, &["e1"]).map(drop)
    }),
    ("a show", "shows", |p| {
        get_shows_by_ids(p, &["s1".into()]).map(drop)
    }),
    ("a show's picture size", "files", |p| {
        get_shows_by_ids(p, &["s1".into()]).map(drop)
    }),
    ("what was read of a server", "import_passes", |p| {
        imports::pass_read_at(p, "srv", "plays").map(drop)
    }),
    ("the run before", "job_runs", |p| {
        previous_run_failed(p, "scan", "r1").map(drop)
    }),
    ("a portrait's address", "people_found", |p| {
        people_found::source_of(p, "/a.webp").map(drop)
    }),
    ("a suggestion", "item_suggestions", |p| {
        get_suggestion(p, "e1").map(drop)
    }),
    ("a written title", "title_edits", |p| {
        title_edits::written(
            p,
            title_edits::Title {
                kind: "item",
                id: "e1",
            },
        )
        .map(drop)
    }),
    ("a vector's width", "item_vectors", |p| {
        vector_dim(p, "e1").map(drop)
    }),
    ("a phrase's vector", "phrase_vectors", |p| {
        phrase_vector(
            p,
            &Phrase {
                module: "m",
                dim: 2,
                text: "sea",
            },
        )
        .map(drop)
    }),
    ("the resume row", "progress", |p| {
        continue_watching(p, "u1", whole()).map(drop)
    }),
    ("the resume row's show", "shows", |p| {
        continue_watching(p, "u1", whole()).map(drop)
    }),
    ("the resume ids", "progress", |p| {
        continue_watching_ids(p, "u1", whole()).map(drop)
    }),
    ("every show's progress", "progress", |p| {
        show_progress(p, "u1", whole()).map(drop)
    }),
    ("one show's progress", "progress", |p| {
        show_progress_one(p, ("u1", "s1"), whole()).map(drop)
    }),
    ("a finished mark", "watched", |p| {
        mark_finished(p, "u1", "e1")
    }),
    ("a listed title", "my_list", |p| add_to_list(p, "u1", "s1")),
    ("the wanted rows", "wanted", |p| {
        prune_wanted(p, "r1", &["w1".into()]).map(drop)
    }),
    ("the password", "passkeys", |p| {
        sign_in_means(p, "u1").map(drop)
    }),
    ("the linked identities", "identities", |p| {
        sign_in_means(p, "u1").map(drop)
    }),
    ("the reactions", "reactions", |p| {
        reactions(p, "u1").map(drop)
    }),
    ("the interrupted imports", "imports", |p| {
        imports::fail_interrupted(p, 0).map(drop)
    }),
    ("the titles of a server", "import_titles", |p| {
        imports::described(p, "srv", &["t1"]).map(drop)
    }),
    ("an item's own markers", "markers", |p| {
        Ok(markers_for_item(&*p.get()?, "e1").map(drop)?)
    }),
    ("the stage's queue", "pipeline_tasks", |p| {
        pipeline::claim_batch(p, "scan", 1, 0).map(drop)
    }),
    ("the stage's tally", "pipeline_tasks", |p| {
        pipeline::counts(p, "scan").map(drop)
    }),
    ("the episode to resume", "progress", |p| {
        up_next_episode(p, ("u1", "s1"), whole()).map(drop)
    }),
    ("the episodes watched", "watched", |p| {
        up_next_episode(p, ("nobody", "s1"), whole()).map(drop)
    }),
    ("the ruled titles", "profile_title_rules", |p| {
        title_rules::ruled_titles(p, "u1").map(drop)
    }),
    ("the languages held", "translations", |p| {
        translations::stale_langs(p, "item", "e1", &["fr"]).map(drop)
    }),
    ("the episodes after one", "items", |p| {
        following_episodes(p, "e1", 1).map(drop)
    }),
    ("the switches of a type", "notification_type_prefs", |p| {
        let kind = TypeDefault {
            name: "new_episode",
            pushes: true,
        };
        Ok(notifications::allows(&*p.get()?, "u1", news().category, Some(kind)).map(drop)?)
    }),
    ("the news to fold into", "notifications", |p| {
        notifications::insert_notification(&*p.get()?, "u1", &news()).map(drop)
    }),
    ("the plays of a period", "play_history", |p| {
        history_since(p, 0, None, None).map(drop)
    }),
];

fn whole() -> WatchThresholds {
    WatchThresholds::default()
}

fn news() -> StoredNotification {
    let spec = NotificationSpec::new(NotificationEvent::RequestApproved, "title", "body");
    StoredNotification {
        group_key: Some("g1".into()),
        ..StoredNotification::from_spec("n1", &spec, 1)
    }
}

pub(super) fn library_with_a_started_episode() -> TempPool {
    let pool = temp_pool("failed-reads");
    pool.get()
        .unwrap()
        .execute_batch(
            "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','shows','/x','t');
             INSERT INTO shows (id,library,title,added_at) VALUES ('s1','lib','Show','t');
             INSERT INTO items (id,kind,title,container,library,added_at,show_id,season,episode)
               VALUES ('e1','episode','E','mkv','lib','t','s1',1,1);
             INSERT INTO files (id,item_id,abs_path) VALUES ('f1','e1','/e1.mkv');
             INSERT INTO users (id,email,username,password_hash,created_at)
               VALUES ('u1','a@b.c','ana','x','t');",
        )
        .unwrap();
    upsert_progress(&pool, "u1", "e1", 300_000, Some(1_000_000)).unwrap();
    pool
}

#[test]
fn a_read_the_database_refuses_is_an_error_and_never_an_empty_answer() {
    let pool = library_with_a_started_episode();
    let rename = |from: &str, to: &str| {
        let sql = format!("ALTER TABLE {from} RENAME TO {to}");
        pool.execute(&sql, []).unwrap();
    };

    let unnoticed = READS.iter().filter(|(what, table, read)| {
        read(&pool).unwrap_or_else(|e| panic!("{what} is not read from a sound database: {e}"));
        rename(table, "gone");
        let answered = read(&pool).is_ok();
        rename("gone", table);
        answered
    });
    let unnoticed: Vec<&str> = unnoticed.map(|(what, _, _)| *what).collect();

    assert!(unnoticed.is_empty(), "{unnoticed:?}");
}
