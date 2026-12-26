use std::collections::HashMap;

use tokio::sync::broadcast::Receiver;

use super::super::stages::Core;
use super::this_machine::{
    a_source, answered, at, became, films_at, libraries, review, source_ids, sources,
    this_machine,
};
use super::*;
use crate::infra::events::Envelope;
use crate::model::imports::Status;

fn scans_asked_for(events: &mut Receiver<Envelope>) -> usize {
    let mut asked = 0;
    while let Ok(envelope) = events.try_recv() {
        let event: Value = serde_json::from_str(envelope.payload_unrouted()).unwrap();
        if event["type"] == "job.started" && event["key"] == "library.scan" {
            asked += 1;
        }
    }
    asked
}

fn films_gain_a_second_folder(server: &OtherServer) {
    server.change(|household| {
        household.survey["libraries"][0]["folders"] = json!(["/data/movies", "/data/movies-4k"]);
    });
}

#[tokio::test]
async fn a_kept_library_becomes_a_source_over_its_folders_with_its_kind() {
    let disk = this_machine(&["films", "shows"]);
    let state = importing_from(&household());
    let kept = review(vec![
        answered("1", &[("/data/movies", &at(&disk, "films"))]),
        answered("2", &[("/data/shows", &at(&disk, "shows"))]),
    ]);

    let ran = import(&state, &Core, &kept);

    let ids = source_ids(&state);
    assert_eq!(
        sources(&state),
        vec![
            ("Films".into(), "movies".into(), vec![at(&disk, "films")]),
            ("Shows".into(), "shows".into(), vec![at(&disk, "shows")]),
        ]
    );
    assert_eq!(ran.import.report.libraries, libraries(2, 2));
    assert_eq!(
        became(&state),
        HashMap::from([("1".into(), ids[0].clone()), ("2".into(), ids[1].clone())])
    );
}

#[tokio::test]
async fn a_source_is_mixed_as_its_library_is_and_a_library_of_music_makes_none() {
    let disk = this_machine(&["films", "shows"]);
    let there = household();
    there.0.lock().unwrap().survey["libraries"][0]["kind"] = json!("mixed");
    there.0.lock().unwrap().survey["libraries"][1]["kind"] = json!("music");
    let state = importing_from(&there);
    let kept = review(vec![
        answered("1", &[("/data/movies", &at(&disk, "films"))]),
        answered("2", &[("/data/shows", &at(&disk, "shows"))]),
    ]);

    import(&state, &Core, &kept);

    let kinds: Vec<_> = sources(&state).into_iter().map(|(_, kind, _)| kind).collect();
    assert_eq!(kinds, ["mixed"]);
}

#[tokio::test]
async fn a_library_over_the_folders_of_a_source_this_server_has_uses_it_and_adds_none() {
    let disk = this_machine(&["films"]);
    let state = importing_from(&household());
    let movies = a_source(&state, "Movies", &at(&disk, "films"));
    let mut events = state.events.subscribe();

    let ran = import(&state, &Core, &films_at(&at(&disk, "films")));

    assert_eq!(source_ids(&state), vec![movies.clone()]);
    assert_eq!(became(&state), HashMap::from([("1".into(), movies)]));
    assert_eq!(ran.import.report.libraries, libraries(1, 1));
    assert_eq!(scans_asked_for(&mut events), 0);
}

#[tokio::test]
async fn a_library_below_a_folder_of_a_source_uses_that_source() {
    let disk = this_machine(&["video/films"]);
    let state = importing_from(&household());
    let media = a_source(&state, "Media", &at(&disk, "video"));

    import(&state, &Core, &films_at(&at(&disk, "video/films")));

    assert_eq!(source_ids(&state), vec![media.clone()]);
    assert_eq!(became(&state), HashMap::from([("1".into(), media)]));
}

#[tokio::test]
async fn a_library_partly_under_a_source_gives_that_source_its_other_folders() {
    let disk = this_machine(&["films", "films-4k"]);
    let server = household();
    films_gain_a_second_folder(&server);
    let state = importing_from(&server);
    let movies = a_source(&state, "Movies", &at(&disk, "films"));
    let both = review(vec![answered(
        "1",
        &[
            ("/data/movies", &at(&disk, "films")),
            ("/data/movies-4k", &at(&disk, "films-4k")),
        ],
    )]);

    import(&state, &Core, &both);

    assert_eq!(source_ids(&state), vec![movies]);
    assert_eq!(
        sources(&state)[0].2,
        vec![at(&disk, "films"), at(&disk, "films-4k")]
    );
}

#[tokio::test]
async fn a_second_import_asks_for_no_folder_again_and_adds_no_second_source() {
    let disk = this_machine(&["films"]);
    let state = importing_from(&household());
    import(&state, &Core, &films_at(&at(&disk, "films")));
    let first = (source_ids(&state), became(&state));

    let again = import(&state, &Core, &kept(&["1"], &[]));

    assert_eq!((source_ids(&state), became(&state)), first);
    assert_eq!(first.0.len(), 1);
    assert_eq!(again.import.report.libraries, libraries(1, 0));
}

#[tokio::test]
async fn a_library_offered_again_before_it_was_recorded_makes_no_second_source() {
    let disk = this_machine(&["films"]);
    let state = importing_from(&household());
    import(&state, &Core, &films_at(&at(&disk, "films")));
    let made = source_ids(&state);
    state.db.execute("DELETE FROM import_records", []).unwrap();

    import(&state, &Core, &films_at(&at(&disk, "films")));

    assert_eq!(source_ids(&state), made);
    assert_eq!(
        became(&state),
        HashMap::from([("1".into(), made[0].clone())])
    );
}

#[tokio::test]
async fn a_folder_a_library_gains_later_is_added_to_the_source_it_became() {
    let disk = this_machine(&["films", "films-4k"]);
    let server = household();
    let state = importing_from(&server);
    import(&state, &Core, &films_at(&at(&disk, "films")));
    let made = source_ids(&state);
    films_gain_a_second_folder(&server);
    let grown = review(vec![answered(
        "1",
        &[("/data/movies-4k", &at(&disk, "films-4k"))],
    )]);

    let again = import(&state, &Core, &grown);

    assert_eq!(source_ids(&state), made);
    assert_eq!(
        sources(&state)[0].2,
        vec![at(&disk, "films"), at(&disk, "films-4k")]
    );
    assert_eq!(again.import.report.libraries, libraries(1, 1));
}

#[tokio::test]
async fn a_scan_is_asked_for_once_after_an_import_added_sources() {
    let disk = this_machine(&["films", "shows"]);
    let state = importing_from(&household());
    let mut events = state.events.subscribe();
    let kept = review(vec![
        answered("1", &[("/data/movies", &at(&disk, "films"))]),
        answered("2", &[("/data/shows", &at(&disk, "shows"))]),
    ]);

    import(&state, &Core, &kept);

    assert_eq!(scans_asked_for(&mut events), 1);
}

fn a_saved_list_that_cannot_be_read(state: &crate::state::SharedState) -> serde_json::Value {
    let unreadable = json!([{ "name": "Films" }]);
    db::settings_set(&state.db, "libraries", &unreadable).unwrap();
    state.settings.reload(&state.db);
    unreadable
}

#[tokio::test]
async fn an_import_makes_no_source_while_the_saved_library_list_cannot_be_read() {
    let disk = this_machine(&["films"]);
    let state = importing_from(&household());
    let unreadable = a_saved_list_that_cannot_be_read(&state);

    let ran = import(&state, &Core, &films_at(&at(&disk, "films")));

    assert_eq!(ran.import.status, Status::Failed);
    assert_eq!(state.settings.get("libraries"), unreadable);
    assert!(became(&state).is_empty());
}

#[tokio::test]
async fn an_import_that_meets_a_list_it_cannot_read_leaves_nothing_half_done() {
    let disk = this_machine(&["films"]);
    let state = importing_from(&household());
    a_saved_list_that_cannot_be_read(&state);
    let mut selection = films_at(&at(&disk, "films"));
    selection.users = vec![KeptUser {
        id: "42".into(),
        account: AccountChoice::Proposed,
    }];
    let mut events = state.events.subscribe();

    let ran = import(&state, &Core, &selection);

    let server_id = db::imports::server_key(IMPORTER, "srv");
    let said = ran.result.unwrap_err().to_string();
    assert!(said.contains("cannot read"), "{said}");
    assert_eq!(ran.import.status, Status::Failed);
    assert!(db::imports::kept_folders(&state.db, &server_id)
        .unwrap()
        .is_empty());
    assert_eq!(db::admin_users(&state.db).unwrap().len(), 0);
    assert!(records(&state).is_empty());
    assert_eq!(scans_asked_for(&mut events), 0);
    assert_eq!(ran.import.report.libraries, libraries(0, 0));
    assert_eq!(ran.import.failure.and_then(|failure| failure.message), None);
}
