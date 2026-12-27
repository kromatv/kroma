use kroma_module_host::HostCtx;

use serde_json::json;

use super::*;
use crate::services::reco::genre::{COMEDY, CRIME, HORROR};
use crate::test_support;
use kroma_domain::{LibraryScope, MaturityLevel, ParamValue};

fn seeded() -> (crate::state::SharedState, String) {
    let state = test_support::test_state();
    let user = kroma_db::create_user(&state.db, "ana@test.dev", "Ana", "h", &[])
        .unwrap()
        .id;
    state.sql(
        "INSERT INTO libraries (id,name,kind,path,added_at) \
         VALUES ('lib','Films','movies','/x','2020-01-01T00:00:00Z')",
    );
    (state, user)
}

// No `rusqlite` in this crate to bind with; the values are the tests' own.
fn add_movie(state: &crate::state::SharedState, id: &str, title: &str, added_at: &str) {
    state.sql(&format!(
        "INSERT INTO items (id,kind,title,container,library,added_at) \
         VALUES ('{id}','movie','{title}','mkv','lib','{added_at}')"
    ));
}

fn add_poster(state: &crate::state::SharedState, kind: &str, id: &str, url: &str) {
    state.sql(&format!(
        "INSERT INTO metadata_core (subject_kind,subject_id,poster_url,updated_at) \
         VALUES ('{kind}','{id}','{url}',0)"
    ));
}

fn unread(state: &crate::state::SharedState, user: &str) -> u32 {
    let conn = state.db.get().unwrap();
    db::notifications::unread_count(&conn, user).unwrap()
}

#[test]
fn the_first_run_adopts_the_library_and_notifies_nobody() {
    let (state, user) = seeded();
    add_movie(&state, "m1", "Dune", "2026-01-01T00:00:00Z");
    add_movie(&state, "m2", "Arrival", "2026-01-02T00:00:00Z");

    let summary = run(&state).unwrap();
    assert!(summary.seeded);
    assert_eq!(summary.sent, 0);
    assert_eq!(unread(&state, &user), 0);
    assert_eq!(state.setting_str(WATERMARK_KEY, ""), "2026-01-02T00:00:00Z");
}

#[test]
fn a_title_added_after_the_watermark_is_announced_once() {
    let (state, user) = seeded();
    add_movie(&state, "m1", "Dune", "2026-01-01T00:00:00Z");
    run(&state).unwrap(); // seed

    add_movie(&state, "m2", "Arrival", "2026-01-03T00:00:00Z");
    let summary = run(&state).unwrap();
    assert!(!summary.seeded);
    assert_eq!(summary.movies, 1);
    assert_eq!(summary.sent, 1);
    assert_eq!(unread(&state, &user), 1);

    let again = run(&state).unwrap();
    assert_eq!(again.movies, 0);
    assert_eq!(again.sent, 0);
    assert_eq!(unread(&state, &user), 1);
}

#[test]
fn a_single_new_film_links_straight_to_it() {
    let (state, user) = seeded();
    add_movie(&state, "m1", "Dune", "2026-01-01T00:00:00Z");
    run(&state).unwrap();
    add_movie(&state, "m2", "Arrival", "2026-01-03T00:00:00Z");
    run(&state).unwrap();

    let conn = state.db.get().unwrap();
    let rows = db::notifications::list_notifications(&conn, &user, 10, false).unwrap();
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].link.as_deref(), Some("/movies/m2"));
    assert_eq!(
        rows[0].params.get("title"),
        Some(&ParamValue::Text("Arrival".into()))
    );
    assert_eq!(rows[0].actions.len(), 1);
}

#[test]
fn a_lone_arrival_is_about_the_title_and_a_batch_is_about_the_list() {
    let (state, user) = seeded();
    add_movie(&state, "m1", "Dune", "2026-01-01T00:00:00Z");
    run(&state).unwrap();
    add_movie(&state, "m2", "Arrival", "2026-01-03T00:00:00Z");
    run(&state).unwrap();
    add_movie(&state, "m3", "Sicario", "2026-01-04T00:00:00Z");
    add_movie(&state, "m4", "Prisoners", "2026-01-05T00:00:00Z");
    run(&state).unwrap();

    let conn = state.db.get().unwrap();
    let rows = db::notifications::list_notifications(&conn, &user, 10, false).unwrap();
    assert_eq!(rows[1].subject, Some(NotificationSubject::movie("m2")));
    assert_eq!(rows[1].data, Some(json!({ "count": 1, "itemId": "m2" })));
    assert_eq!(rows[0].subject, None);
    assert_eq!(rows[0].data, Some(json!({ "count": 2 })));
}

#[test]
fn an_episode_announcement_is_about_the_show_it_belongs_to() {
    let (state, user) = seeded();
    add_show(&state, "shw", "Severance", &user);
    adopt(&state);
    add_episode(&state, "e1", "shw", 1, 4, "2026-02-01T00:00:00Z");
    run(&state).unwrap();

    let conn = state.db.get().unwrap();
    let rows = db::notifications::list_notifications(&conn, &user, 10, false).unwrap();
    assert_eq!(rows[0].subject, Some(NotificationSubject::show("shw")));
    assert_eq!(
        rows[0].data,
        Some(json!({ "showId": "shw", "count": 1, "season": 1, "episode": 4 }))
    );
}

#[test]
fn a_new_film_carries_its_poster() {
    let (state, user) = seeded();
    add_movie(&state, "m1", "Dune", "2026-01-01T00:00:00Z");
    run(&state).unwrap();
    add_movie(&state, "m2", "Arrival", "2026-01-03T00:00:00Z");
    add_poster(&state, "item", "m2", "/api/images/arrival.webp");
    run(&state).unwrap();

    let conn = state.db.get().unwrap();
    let rows = db::notifications::list_notifications(&conn, &user, 10, false).unwrap();
    assert_eq!(
        rows[0].image_url.as_deref(),
        Some("/api/images/arrival.webp")
    );
}

#[test]
fn a_batch_becomes_one_notification_that_counts_them() {
    let (state, user) = seeded();
    add_movie(&state, "m0", "Seed", "2026-01-01T00:00:00Z");
    run(&state).unwrap();
    for (i, title) in ["A", "B", "C"].iter().enumerate() {
        add_movie(
            &state,
            &format!("m{i}x"),
            title,
            &format!("2026-01-0{}T00:00:00Z", i + 3),
        );
    }

    let summary = run(&state).unwrap();
    assert_eq!(summary.movies, 3);
    assert_eq!(summary.sent, 1);
    assert_eq!(unread(&state, &user), 1);

    let conn = state.db.get().unwrap();
    let rows = db::notifications::list_notifications(&conn, &user, 10, false).unwrap();
    assert_eq!(
        rows[0].params.get("count"),
        Some(&ParamValue::Text("3".into()))
    );
    assert_eq!(rows[0].link.as_deref(), Some("/movies"));
}

fn add_genre(state: &crate::state::SharedState, id: &str, genre: u32) {
    state.sql(&format!(
        "UPDATE items SET metadata = json('{{\"tmdbUrl\":\"x\",\"tmdbGenreIds\":[{genre}]}}') WHERE id = '{id}'"
    ));
}

fn named(state: &crate::state::SharedState, user: &str) -> (Option<ParamValue>, Option<String>) {
    let conn = state.db.get().unwrap();
    let rows = db::notifications::list_notifications(&conn, user, 10, false).unwrap();
    (
        rows[0].params.get("title").cloned(),
        rows[0].image_url.clone(),
    )
}

#[test]
fn a_batch_names_the_film_that_suits_each_reader_most() {
    let (state, ana) = seeded();
    let bob = db::create_user(&state.db, "bob@test.dev", "Bob", "h", &[])
        .unwrap()
        .id;
    for (reader, genre) in [(&ana, COMEDY), (&bob, HORROR)] {
        for n in 0..4 {
            let id = format!("seen-{genre}-{n}");
            add_movie(&state, &id, &id, "2026-01-01T00:00:00Z");
            add_genre(&state, &id, genre);
            db::mark_watched(&state.db, reader, &id).unwrap();
        }
    }
    run(&state).unwrap();
    for (n, (title, genre)) in [("Scream", HORROR), ("Heat", CRIME), ("Airplane", COMEDY)]
        .into_iter()
        .enumerate()
    {
        add_movie(
            &state,
            title,
            title,
            &format!("2026-01-0{}T00:00:00Z", 5 - n),
        );
        add_genre(&state, title, genre);
        add_poster(&state, "item", title, &format!("/api/images/{title}.webp"));
    }

    let summary = run(&state).unwrap();

    let told = |title: &str| {
        (
            Some(ParamValue::Text(title.into())),
            Some(format!("/api/images/{title}.webp")),
        )
    };
    assert_eq!((summary.movies, summary.sent), (3, 2));
    assert_eq!(named(&state, &ana), told("Airplane"));
    assert_eq!(named(&state, &bob), told("Scream"));
}

#[test]
fn a_batch_is_announced_when_nobody_can_say_which_film_suits_a_reader() {
    let (state, ana) = seeded();
    add_movie(&state, "m0", "Seed", "2026-01-01T00:00:00Z");
    run(&state).unwrap();
    add_movie(&state, "m1", "Heat", "2026-01-03T00:00:00Z");
    add_movie(&state, "m2", "Alien", "2026-01-04T00:00:00Z");
    state.sql("DROP TABLE item_vectors");

    let summary = run(&state).unwrap();

    assert_eq!((summary.movies, summary.sent), (2, 1));
    assert_eq!(named(&state, &ana).0, Some(ParamValue::Text("Alien".into())));
}

#[test]
fn muting_the_media_category_silences_the_digest_for_that_user() {
    let (state, user) = seeded();
    add_movie(&state, "m1", "Dune", "2026-01-01T00:00:00Z");
    run(&state).unwrap();
    db::notifications::set_prefs(
        &state.db,
        &user,
        &[kroma_domain::CategoryPref {
            category: kroma_domain::NotificationCategory::Media,
            in_app: false,
            push: false,
        }],
        &[],
    )
    .unwrap();

    add_movie(&state, "m2", "Arrival", "2026-01-03T00:00:00Z");
    let summary = run(&state).unwrap();
    assert_eq!(summary.movies, 1);
    assert_eq!(summary.sent, 0);
    assert_eq!(unread(&state, &user), 0);
    assert_eq!(state.setting_str(WATERMARK_KEY, ""), "2026-01-03T00:00:00Z");
}

fn movie(id: &str, title: &str, added: &str) -> AddedTitle {
    AddedTitle {
        id: id.into(),
        kind: "movie".into(),
        title: title.into(),
        show_id: None,
        show_title: None,
        season: None,
        episode: None,
        added_at: added.into(),
        poster_url: Some(format!("/api/images/{id}.webp")),
    }
}

fn episode(id: &str, show: &str, season: u32, ep: u32) -> AddedTitle {
    AddedTitle {
        id: id.into(),
        kind: "episode".into(),
        title: format!("Episode {ep}"),
        show_id: Some(show.into()),
        show_title: Some("The Office".into()),
        season: Some(season),
        episode: Some(ep),
        added_at: "2026-01-01T00:00:00Z".into(),
        poster_url: Some(format!("/api/images/{show}.webp")),
    }
}

#[test]
fn split_separates_films_from_episodes_grouped_by_show() {
    let (movies, shows) = split(vec![
        movie("m1", "Dune", "2026-01-02T00:00:00Z"),
        episode("e1", "showA", 1, 1),
        episode("e2", "showA", 1, 2),
        episode("e3", "showB", 3, 7),
    ]);
    assert_eq!(movies.len(), 1);
    assert_eq!(shows.len(), 2);
    assert_eq!(shows["showA"].len(), 2);
    assert_eq!(shows["showB"].len(), 1);
}

#[test]
fn an_episode_without_a_show_id_is_treated_as_a_standalone_title() {
    let mut orphan = episode("e1", "showA", 1, 1);
    orphan.show_id = None;
    let (movies, shows) = split(vec![orphan]);
    assert_eq!(movies.len(), 1);
    assert!(shows.is_empty());
}

#[test]
fn a_non_episode_row_carrying_a_show_id_stays_a_standalone_title() {
    let mut odd = movie("m1", "Special", "2026-01-02T00:00:00Z");
    odd.show_id = Some("showA".into());
    let (movies, shows) = split(vec![odd]);
    assert_eq!(movies.len(), 1);
    assert!(shows.is_empty());
}

fn add_show(state: &crate::state::SharedState, show_id: &str, title: &str, follower: &str) {
    state.sql(&format!(
        "INSERT INTO libraries (id,name,kind,path,added_at) \
           VALUES ('lib-tv','Séries','shows','/tv','2020-01-01T00:00:00Z'); \
         INSERT INTO shows (id,library,title,added_at) \
           VALUES ('{show_id}','lib-tv','{title}','2020-01-01T00:00:00Z'); \
         INSERT INTO my_list (user_id,item_id,added_at) VALUES ('{follower}','{show_id}',0);"
    ));
}

fn add_episode(
    state: &crate::state::SharedState,
    id: &str,
    show_id: &str,
    season: u32,
    episode: u32,
    added_at: &str,
) {
    state.sql(
        &format!(
        "INSERT INTO items (id,kind,title,container,library,show_id,season,episode,added_at) \
         VALUES ('{id}','episode','Ep {episode}','mkv','lib-tv','{show_id}',{season},{episode},'{added_at}')"
    ),
    );
}

fn bodies(state: &crate::state::SharedState, user: &str) -> Vec<String> {
    let conn = state.db.get().unwrap();
    db::notifications::list_notifications(&conn, user, 20, false)
        .unwrap()
        .into_iter()
        .map(|n| n.body_key)
        .collect()
}

fn adopt(state: &crate::state::SharedState) {
    add_movie(state, "baseline", "Baseline", "2020-01-01T00:00:00Z");
    let seeded = run(state).unwrap();
    assert!(seeded.seeded, "the baseline should have been adopted");
}

#[test]
fn an_empty_library_keeps_seeding_until_it_has_something() {
    let (state, user) = seeded();
    assert!(run(&state).unwrap().seeded);
    assert_eq!(state.setting_str(WATERMARK_KEY, ""), "");

    add_movie(&state, "m1", "Dune", "2026-01-01T00:00:00Z");
    let second = run(&state).unwrap();
    assert!(second.seeded, "still adopting, not announcing");
    assert_eq!(second.sent, 0);
    assert_eq!(unread(&state, &user), 0);
    assert_eq!(state.setting_str(WATERMARK_KEY, ""), "2026-01-01T00:00:00Z");
}

#[test]
fn a_single_new_episode_is_announced_by_its_number() {
    let (state, user) = seeded();
    add_show(&state, "shw", "Severance", &user);
    adopt(&state);

    add_episode(&state, "e1", "shw", 1, 4, "2026-02-01T00:00:00Z");
    let summary = run(&state).unwrap();
    assert_eq!(summary.sent, 1);
    assert_eq!(unread(&state, &user), 1);
    assert_eq!(bodies(&state, &user), ["notifications.media.episode.body"]);
}

#[test]
fn a_new_episode_carries_the_shows_poster() {
    let (state, user) = seeded();
    add_show(&state, "shw", "Severance", &user);
    add_poster(&state, "show", "shw", "/api/images/severance.webp");
    adopt(&state);

    add_episode(&state, "e1", "shw", 1, 4, "2026-02-01T00:00:00Z");
    run(&state).unwrap();

    let conn = state.db.get().unwrap();
    let rows = db::notifications::list_notifications(&conn, &user, 10, false).unwrap();
    assert_eq!(
        rows[0].image_url.as_deref(),
        Some("/api/images/severance.webp")
    );
}

#[test]
fn a_season_drop_reads_as_one_arrival_not_four() {
    let (state, user) = seeded();
    add_show(&state, "shw", "Severance", &user);
    adopt(&state);

    for ep in 1..=4 {
        add_episode(
            &state,
            &format!("e{ep}"),
            "shw",
            1,
            ep,
            "2026-02-01T00:00:00Z",
        );
    }
    let summary = run(&state).unwrap();
    assert_eq!(summary.sent, 1, "one notification, not four");
    assert_eq!(unread(&state, &user), 1);
    assert_eq!(
        bodies(&state, &user),
        ["notifications.media.episodeMany.body"]
    );
}

#[test]
fn each_show_is_announced_separately() {
    let (state, ana) = seeded();
    let bo = kroma_db::create_user(&state.db, "bo@test.dev", "Bo", "h", &[])
        .unwrap()
        .id;
    add_show(&state, "shw-a", "Severance", &ana);
    {
        let conn = state.db.get().unwrap();
        conn.execute_batch(
            "INSERT INTO shows (id,library,title,added_at) \
               VALUES ('shw-b','lib-tv','Andor','2020-01-01T00:00:00Z'); \
             INSERT INTO my_list (user_id,item_id,added_at) VALUES ('BO','shw-b',0);"
                .replace("BO", &bo)
                .as_str(),
        )
        .unwrap();
    }
    adopt(&state);

    add_episode(&state, "a1", "shw-a", 1, 1, "2026-02-01T00:00:00Z");
    add_episode(&state, "b1", "shw-b", 1, 1, "2026-02-01T00:00:00Z");
    let summary = run(&state).unwrap();
    assert_eq!(summary.sent, 2);
    assert_eq!(unread(&state, &ana), 1);
    assert_eq!(unread(&state, &bo), 1);
}

#[test]
fn an_episode_nobody_follows_notifies_nobody() {
    let (state, user) = seeded();
    state.sql(
        "INSERT INTO libraries (id,name,kind,path,added_at) \
           VALUES ('lib-tv','Séries','shows','/tv','2020-01-01T00:00:00Z'); \
         INSERT INTO shows (id,library,title,added_at) \
           VALUES ('shw','lib-tv','Unwatched','2020-01-01T00:00:00Z');",
    );
    adopt(&state);

    add_episode(&state, "e1", "shw", 1, 1, "2026-02-01T00:00:00Z");
    let summary = run(&state).unwrap();
    assert_eq!(summary.sent, 0);
    assert_eq!(unread(&state, &user), 0);
}

#[test]
fn movies_and_episodes_in_one_night_are_announced_separately() {
    let (state, user) = seeded();
    add_show(&state, "shw", "Severance", &user);
    adopt(&state);

    add_movie(&state, "m9", "Dune", "2026-02-01T00:00:00Z");
    add_episode(&state, "e1", "shw", 1, 1, "2026-02-01T00:00:00Z");
    let summary = run(&state).unwrap();
    assert_eq!(summary.sent, 2, "one for the film, one for the show");
    assert_eq!(unread(&state, &user), 2);
}

fn add_member(state: &crate::state::SharedState, name: &str) -> String {
    kroma_db::create_user(&state.db, &format!("{name}@test.dev"), name, "h", &[])
        .unwrap()
        .id
}

fn keep_to_films(state: &crate::state::SharedState, user: &str) {
    let scope = LibraryScope::Only(vec!["lib".into()]);
    kroma_db::set_user_libraries(&state.db, user, &scope).unwrap();
}

fn add_movie_elsewhere(state: &crate::state::SharedState, id: &str, added_at: &str) {
    state.sql(&format!(
        "INSERT OR IGNORE INTO libraries (id,name,kind,path,added_at) \
           VALUES ('lib-b','Archive','movies','/b','2020-01-01T00:00:00Z'); \
         INSERT INTO items (id,kind,title,container,library,added_at) \
           VALUES ('{id}','movie','Kept {id}','mkv','lib-b','{added_at}')"
    ));
}

fn subjects(state: &crate::state::SharedState, user: &str) -> Vec<Option<NotificationSubject>> {
    let conn = state.db.get().unwrap();
    db::notifications::list_notifications(&conn, user, 10, false)
        .unwrap()
        .into_iter()
        .map(|n| n.subject)
        .collect()
}

#[test]
fn a_film_outside_a_members_libraries_is_not_announced_to_them() {
    let (state, ana) = seeded();
    let bo = add_member(&state, "bo");
    keep_to_films(&state, &bo);
    adopt(&state);
    add_movie_elsewhere(&state, "m2", "2026-01-03T00:00:00Z");

    run(&state).unwrap();

    assert_eq!(unread(&state, &ana), 1);
    assert_eq!(unread(&state, &bo), 0);
}

#[test]
fn a_batch_names_only_the_films_a_member_may_see() {
    let (state, ana) = seeded();
    let bo = add_member(&state, "bo");
    keep_to_films(&state, &bo);
    adopt(&state);
    add_movie(&state, "m1", "Dune", "2026-01-02T00:00:00Z");
    add_movie_elsewhere(&state, "m2", "2026-01-03T00:00:00Z");
    add_movie_elsewhere(&state, "m3", "2026-01-04T00:00:00Z");

    let summary = run(&state).unwrap();

    assert_eq!(summary.sent, 2);
    assert_eq!(
        subjects(&state, &bo),
        [Some(NotificationSubject::movie("m1"))]
    );
    assert_eq!(subjects(&state, &ana), [None]);
}

#[test]
fn a_film_a_profiles_ceiling_keeps_from_it_is_not_announced_to_it() {
    let (state, ana) = seeded();
    let kid = add_member(&state, "kid");
    kroma_db::set_maturity_level(&state.db, &kid, MaturityLevel::Ten).unwrap();
    adopt(&state);
    add_movie(&state, "m2", "Unrated", "2026-01-03T00:00:00Z");

    run(&state).unwrap();

    assert_eq!(unread(&state, &ana), 1);
    assert_eq!(unread(&state, &kid), 0);
}

#[test]
fn a_new_episode_reaches_no_follower_kept_from_the_show() {
    let (state, user) = seeded();
    add_show(&state, "shw", "Severance", &user);
    keep_to_films(&state, &user);
    adopt(&state);
    add_episode(&state, "e1", "shw", 1, 4, "2026-02-01T00:00:00Z");

    let summary = run(&state).unwrap();

    assert_eq!(summary.sent, 0);
    assert_eq!(unread(&state, &user), 0);
}

#[test]
fn a_new_episode_offers_to_watch_its_show() {
    let (state, user) = seeded();
    add_show(&state, "shw", "Severance", &user);
    adopt(&state);
    add_episode(&state, "e1", "shw", 1, 4, "2026-02-01T00:00:00Z");
    run(&state).unwrap();

    let conn = state.db.get().unwrap();
    let rows = db::notifications::list_notifications(&conn, &user, 10, false).unwrap();
    let [watch] = rows[0].actions.as_slice() else {
        panic!("one button, got {}", rows[0].actions.len());
    };
    assert_eq!(watch.verb, Some(ActionVerb::Watch));
    assert_eq!(watch.href, "/shows/shw");
}

#[test]
fn a_season_drop_is_titled_and_counted_as_several_episodes() {
    let (state, user) = seeded();
    add_show(&state, "shw", "Severance", &user);
    adopt(&state);
    for ep in 1..=3 {
        add_episode(
            &state,
            &format!("e{ep}"),
            "shw",
            2,
            ep,
            "2026-02-01T00:00:00Z",
        );
    }
    run(&state).unwrap();

    let conn = state.db.get().unwrap();
    let rows = db::notifications::list_notifications(&conn, &user, 10, false).unwrap();
    assert_eq!(rows[0].title_key, "notifications.media.episodeMany.title");
    assert_eq!(
        rows[0].params.get("count"),
        Some(&ParamValue::Text("3".into()))
    );
}

#[test]
fn a_single_episode_keeps_the_singular_title_and_its_number() {
    let (state, user) = seeded();
    add_show(&state, "shw", "Severance", &user);
    adopt(&state);
    add_episode(&state, "e1", "shw", 1, 4, "2026-02-01T00:00:00Z");
    run(&state).unwrap();

    let conn = state.db.get().unwrap();
    let rows = db::notifications::list_notifications(&conn, &user, 10, false).unwrap();
    assert_eq!(rows[0].title_key, "notifications.media.episode.title");
    assert_eq!(
        rows[0].params.get("episode"),
        Some(&ParamValue::Text("S01E04".into()))
    );
}
