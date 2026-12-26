use kroma_db::notifications::TypeChoice;
use kroma_domain::{LibraryScope, ParamValue};

use super::*;
use crate::services::notify::suggest::fixtures::{told_by_the_provider, House, DAY, HOUR};
use crate::services::reco::genre::{COMEDY, HORROR};

const NOW: i64 = 20_000 * DAY + 20 * HOUR + 300;

fn text(value: &str) -> Option<ParamValue> {
    Some(ParamValue::Text(value.into()))
}

#[test]
fn a_viewer_is_told_of_the_title_that_suits_them_most_before_they_usually_watch() {
    let house = House::at(NOW, &[("scream", HORROR), ("airplane", COMEDY)]);

    let early = run(&house.state, NOW - HOUR).unwrap();
    let sent = run(&house.state, NOW).unwrap();
    let again = run(&house.state, NOW + DAY).unwrap();

    assert_eq!((early, sent, again), (0, 1, 0));
    assert_eq!(house.suggested(), ["airplane"]);
    let told = house.told().remove(0);
    assert_eq!(told.event, NotificationEvent::MediaSuggested);
    assert_eq!(told.body_key, "notifications.media.suggested.genre");
    assert_eq!(told.params.get("title").cloned(), text("The airplane"));
    assert_eq!(
        told.params.get("genre"),
        Some(&ParamValue::Key("genre.comedy".into()))
    );
    assert_eq!(told.subject, Some(NotificationSubject::movie("airplane")));
    assert_eq!(told.link.as_deref(), Some("/movies/airplane"));
    assert_eq!(told.image_url.as_deref(), Some("/api/images/airplane.webp"));
    assert_eq!(told.actions[0].href, "/movies/airplane");
}

#[test]
fn a_title_the_viewer_knows_of_is_never_the_one() {
    let house = House::at(
        NOW,
        &[
            ("saved", COMEDY),
            ("refused", COMEDY),
            ("told", COMEDY),
            ("tried", COMEDY),
        ],
    );
    db::add_to_list(&house.state.db, &house.ann, "saved").unwrap();
    db::mark_not_interested(&house.state.db, &house.ann, "refused").unwrap();
    house.state.sql(&format!("UPDATE my_list SET added_at = '2020-01-01T00:00:00Z'; UPDATE reactions SET at = {NOW} - {DAY}"));
    house.plays("tried", NOW - 10 * DAY);
    let (user_id, title_id) = (house.ann.clone(), "told".to_string());
    db::note_suggested(
        &house.state.db,
        &Suggested {
            user_id,
            title_id,
            at: NOW - 100 * DAY,
        },
    )
    .unwrap();

    assert_eq!(run(&house.state, NOW).unwrap(), 0);

    house.add("new", COMEDY);

    assert_eq!(run(&house.state, NOW).unwrap(), 1);
    assert_eq!(house.suggested(), ["told", "new"]);
}

#[test]
fn nobody_is_told_while_they_watch_or_before_they_liked_five_titles() {
    let watching = House::at(NOW, &[("airplane", COMEDY)]);
    watching.plays("seen-0", NOW - HOUR);
    let newcomer = House::at(NOW, &[("airplane", COMEDY)]);
    newcomer.state.sql("DELETE FROM watched WHERE item_id = 'seen-4'; UPDATE play_history SET item_id = 'seen-3' WHERE item_id = 'seen-4'");

    assert_eq!(run(&watching.state, NOW).unwrap(), 0);
    assert_eq!(run(&newcomer.state, NOW).unwrap(), 0);
}

#[test]
fn a_title_that_has_nothing_the_viewer_likes_is_not_told_of() {
    let house = House::at(NOW, &[("scream", HORROR)]);

    assert_eq!(run(&house.state, NOW).unwrap(), 0);
}

#[test]
fn a_title_with_more_of_what_the_viewer_turned_down_is_not_told_of() {
    let house = House::at(NOW, &[("shaun", COMEDY)]);
    house.state.sql(&format!("UPDATE items SET metadata = json_set(metadata, '$.tmdbGenreIds', json('[{COMEDY},{HORROR}]')) WHERE id = 'shaun'"));
    for n in 0..12 {
        house.add(&format!("no-{n}"), HORROR);
        db::mark_not_interested(&house.state.db, &house.ann, &format!("no-{n}")).unwrap();
    }
    house
        .state
        .sql(&format!("UPDATE reactions SET at = {NOW} - {DAY}"));

    assert_eq!(run(&house.state, NOW).unwrap(), 0);
}

#[test]
fn a_title_out_of_the_viewers_reach_is_passed_over_for_the_next() {
    let house = House::at(NOW, &[]);
    let many: Vec<String> = (0..30).map(|n| format!("far-{n}")).collect();
    for id in &many {
        house.add(id, COMEDY);
    }
    house
        .state
        .sql("UPDATE items SET library = 'far' WHERE id LIKE 'far-%'");
    house.add("near", COMEDY);
    house
        .state
        .sql("UPDATE items SET metadata = json_set(metadata, '$.rating', 2.0) WHERE id = 'near'");
    db::set_user_libraries(
        &house.state.db,
        &house.ann,
        &LibraryScope::Only(vec!["lib".into()]),
    )
    .unwrap();

    assert_eq!(run(&house.state, NOW).unwrap(), 1);
    assert_eq!(house.suggested(), ["near"]);
}

#[test]
fn a_viewer_who_muted_suggestions_is_told_nothing_and_nothing_is_noted() {
    let house = House::at(NOW, &[("airplane", COMEDY)]);
    let off = TypeChoice {
        in_app: Some(false),
        push: Some(false),
    };
    let muted = [("media.suggested".to_string(), off)];
    db::notifications::set_prefs(&house.state.db, &house.ann, &[], &muted).unwrap();

    assert_eq!(run(&house.state, NOW).unwrap(), 0);
    assert!(house.told().is_empty() && house.suggested().is_empty());
}

#[test]
fn a_suggestion_left_alone_makes_the_next_one_wait_and_one_followed_does_not() {
    let (left, followed, refused) = (told_a_week_ago(), told_a_week_ago(), told_a_week_ago());
    followed.plays("first", NOW - 3 * DAY);
    db::mark_not_interested(&refused.state.db, &refused.ann, "first").unwrap();
    refused
        .state
        .sql(&format!("UPDATE reactions SET at = {NOW} - {DAY}"));

    assert_eq!(run(&left.state, NOW).unwrap(), 0);
    assert_eq!(run(&refused.state, NOW).unwrap(), 0);
    assert_eq!(run(&followed.state, NOW).unwrap(), 1);
}

fn told_a_week_ago() -> House {
    let house = House::at(NOW, &[("first", COMEDY), ("second", COMEDY)]);
    let (user_id, title_id) = (house.ann.clone(), "first".to_string());
    db::note_suggested(
        &house.state.db,
        &Suggested {
            user_id,
            title_id,
            at: NOW - 7 * DAY,
        },
    )
    .unwrap();
    house
}

#[test]
fn a_series_is_told_of_with_its_own_page() {
    let house = House::at(NOW, &[]);
    house.state.sql(&format!(
        "INSERT INTO shows (id,library,title,added_at,metadata) VALUES ('office','lib','The Office','t',{}); \
         INSERT INTO items (id,kind,title,container,library,show_id,season,episode,added_at) \
         VALUES ('e1','episode','Pilot','mkv','lib','office',1,1,'t')",
        told_by_the_provider("office", COMEDY)
    ));

    assert_eq!(run(&house.state, NOW).unwrap(), 1);

    let told = house.told().remove(0);
    assert_eq!(told.subject, Some(NotificationSubject::show("office")));
    assert_eq!(told.link.as_deref(), Some("/shows/office"));
    assert_eq!(told.params.get("title").cloned(), text("The Office"));
}

#[test]
fn the_words_say_what_the_title_has_for_its_viewer() {
    let said = |appeal| {
        let spec = saying_why(appeal);
        let named = ["name", "genre"]
            .iter()
            .find_map(|param| spec.params.get(*param).cloned());
        (spec.body_key.rsplit('.').next().unwrap().to_string(), named)
    };

    assert_eq!(
        said(Some(Appeal::With("Al Pacino"))),
        ("with".into(), text("Al Pacino"))
    );
    assert_eq!(
        said(Some(Appeal::From("Michael Mann"))),
        ("from".into(), text("Michael Mann"))
    );
    assert_eq!(
        said(Some(Appeal::NamedGenre("Noir"))),
        ("genre".into(), text("Noir"))
    );
    assert_eq!(said(None), ("body".into(), None));
}
