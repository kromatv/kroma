use std::sync::Arc;

use super::Stale;
use crate::db;
use crate::model::{Lead, Section, SectionItem};
use crate::services::sections::memo::store_tests::stamp;
use crate::services::sections::Served;
use crate::state::SharedState;
use crate::test_support::{seed_movie, seed_show_episode, test_state};

fn viewer(state: &SharedState) -> String {
    db::create_user(&state.db, "ann@t.dev", "ann", "h", &[])
        .unwrap()
        .id
}

fn row(state: &SharedState, id: &str, titles: &[&str]) -> Section {
    let items = db::entities_by_ids(&state.db, titles).unwrap();
    let notes = titles.iter().map(|title| (title.to_string(), "Why".to_string())).collect();
    Section {
        notes,
        ..Section::rail(id, id.into(), None, items)
    }
}

fn page(rows: Vec<Section>) -> Arc<Served> {
    Arc::new(Served::from(rows))
}

fn stale<V>(value: V) -> Stale<V> {
    Stale {
        value,
        watched_past: Some(Box::new(stamp(0).inputs)),
    }
}

fn shown(sections: &[Section]) -> Vec<(&str, Vec<&str>)> {
    sections
        .iter()
        .map(|section| {
            let ids = section.items.iter().map(SectionItem::id).collect();
            (section.id.as_str(), ids)
        })
        .collect()
}

fn progress_of(section: &Section) -> Option<u8> {
    section.items.iter().find_map(|entry| match entry {
        SectionItem::Show { show } => show.progress,
        SectionItem::Movie { .. } => None,
    })
}

#[test]
fn a_film_begun_leaves_the_recommendations_with_its_note_and_stays_among_the_facts() {
    let state = test_state();
    seed_movie(&state, "m0");
    seed_movie(&state, "m1");
    let ann = viewer(&state);
    let rows = ["for-you", "recent", "trending", "my-list", "watch-again"];
    let page = page(rows.map(|id| row(&state, id, &["m0", "m1"])).to_vec());

    db::upsert_progress(&state.db, &ann, "m0", 60_000, Some(600_000)).unwrap();
    let caught_up = stale(page).caught_up(&state.db, &ann).unwrap();

    assert_eq!(
        shown(&caught_up),
        [
            ("for-you", vec!["m1"]),
            ("recent", vec!["m0", "m1"]),
            ("trending", vec!["m0", "m1"]),
            ("my-list", vec!["m0", "m1"]),
            ("watch-again", vec!["m1"]),
        ]
    );
    let noted: Vec<bool> = caught_up.iter().map(|row| row.notes.contains_key("m0")).collect();
    assert_eq!(noted, [false, true, true, true, false]);
}

#[test]
fn a_film_finished_leaves_the_viewer_s_list_and_a_row_it_was_alone_in_goes() {
    let state = test_state();
    seed_movie(&state, "m0");
    seed_movie(&state, "m1");
    let ann = viewer(&state);
    let page = page(vec![
        row(&state, "spotlight", &["m0"]),
        row(&state, "recent", &["m0"]),
        row(&state, "my-list", &["m0", "m1"]),
    ]);

    db::mark_watched(&state.db, &ann, "m0").unwrap();
    let caught_up = stale(page).caught_up(&state.db, &ann).unwrap();

    assert_eq!(
        shown(&caught_up),
        [("recent", vec!["m0"]), ("my-list", vec!["m1"])]
    );
}

#[test]
fn a_show_whose_episode_was_finished_says_how_far_the_viewer_is() {
    let state = test_state();
    seed_show_episode(&state, "s0", "s0e1");
    seed_show_episode(&state, "s1", "s1e1");
    let ann = viewer(&state);
    let page = page(vec![
        row(&state, "new-episodes", &["s0"]),
        row(&state, "recent-shows", &["s1"]),
        row(&state, "for-you", &["s0", "s1"]),
    ]);

    db::mark_watched(&state.db, &ann, "s0e1").unwrap();
    let caught_up = stale(page).caught_up(&state.db, &ann).unwrap();

    let progress: Vec<Option<u8>> = caught_up.iter().map(progress_of).collect();
    assert_eq!(progress, [Some(100), None, None]);
    assert_eq!(shown(&caught_up)[2], ("for-you", vec!["s1"]));
}

#[test]
fn a_page_nothing_was_watched_past_is_served_as_it_was_built() {
    let state = test_state();
    seed_movie(&state, "m0");
    let ann = viewer(&state);
    let page = page(vec![row(&state, "for-you", &["m0"])]);
    db::mark_watched(&state.db, &ann, "m0").unwrap();
    let lagging = Stale {
        value: Arc::clone(&page),
        watched_past: None,
    };

    let served = lagging.caught_up(&state.db, &ann).unwrap();

    assert!(Arc::ptr_eq(&page, &served));
}

#[test]
fn a_page_that_what_was_watched_changes_nothing_in_is_served_as_it_was_built() {
    let state = test_state();
    seed_movie(&state, "m0");
    seed_movie(&state, "m1");
    seed_show_episode(&state, "s0", "s0e1");
    let ann = viewer(&state);
    let page = page(vec![
        row(&state, "for-you", &["m1", "s0"]),
        row(&state, "recent", &["m0", "m1"]),
    ]);

    db::upsert_progress(&state.db, &ann, "m0", 60_000, Some(600_000)).unwrap();
    let served = stale(Arc::clone(&page)).caught_up(&state.db, &ann).unwrap();

    assert!(Arc::ptr_eq(&page, &served));
}

#[test]
fn a_row_started_from_a_title_stays_while_the_viewer_goes_on_with_it() {
    let state = test_state();
    ["m0", "m1", "m2"]
        .iter()
        .for_each(|id| seed_movie(&state, id));
    let ann = viewer(&state);
    let entry = db::entities_by_ids(&state.db, &["m0"])
        .unwrap()
        .pop()
        .unwrap();
    let because = Section {
        lead: Some(Lead::Title { entry }),
        ..row(&state, "because:m0", &["m1", "m2"])
    };
    let page = page(vec![because]);

    db::upsert_progress(&state.db, &ann, "m0", 60_000, Some(600_000)).unwrap();
    db::upsert_progress(&state.db, &ann, "m1", 60_000, Some(600_000)).unwrap();
    let caught_up = stale(page).caught_up(&state.db, &ann).unwrap();

    assert_eq!(shown(&caught_up), [("because:m0", vec!["m2"])]);
    assert!(caught_up[0].lead.is_some());
}

#[test]
fn a_hero_is_kept_until_the_viewer_begins_it() {
    let state = test_state();
    seed_movie(&state, "m0");
    seed_movie(&state, "m1");
    let ann = viewer(&state);
    let hero = db::entities_by_ids(&state.db, &["m0"]).unwrap().pop().unwrap();

    db::upsert_progress(&state.db, &ann, "m1", 60_000, Some(600_000)).unwrap();
    let another_begun = stale(hero.clone()).caught_up(&state.db, &ann);
    db::upsert_progress(&state.db, &ann, "m0", 60_000, Some(600_000)).unwrap();
    let begun = stale(hero).caught_up(&state.db, &ann);

    assert_eq!(another_begun.as_ref().map(SectionItem::id), Some("m0"));
    assert!(begun.is_none());
}

#[test]
fn a_page_is_not_served_when_what_was_watched_cannot_be_read() {
    let state = test_state();
    seed_movie(&state, "m0");
    let ann = viewer(&state);
    let page = page(vec![row(&state, "recent", &["m0"])]);
    state.sql("DROP TABLE watched");

    assert!(stale(page).caught_up(&state.db, &ann).is_none());
}
