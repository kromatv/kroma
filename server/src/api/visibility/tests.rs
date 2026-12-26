use std::sync::Arc;

use super::*;
use crate::api::test_support;
use crate::model::{
    Ceiling, DiscoverEntry, LibraryScope, MaturityLevel, Permission, Section, SectionItem, Show,
};

fn viewer(libraries: LibraryScope) -> Viewer {
    Viewer {
        user: account(libraries),
        ceiling: Ceiling {
            level: MaturityLevel::Adult,
            reader: "US".into(),
            server: "US".into(),
        },
        rules: Default::default(),
    }
}

fn account(libraries: LibraryScope) -> User {
    User {
        libraries,
        ..test_support::account("alice", &[Permission::Playback])
    }
}

fn movie() -> MediaItem {
    crate::services::demo::demo_data()
        .items
        .into_iter()
        .find(|i| i.show_id.is_none())
        .expect("demo movie")
}

fn episode() -> MediaItem {
    crate::services::demo::demo_data()
        .items
        .into_iter()
        .find(|i| i.show_id.is_some())
        .expect("demo episode")
}

fn series() -> Show {
    crate::services::demo::demo_data()
        .shows
        .into_iter()
        .next()
        .expect("demo show")
}

fn only_films() -> Viewer {
    viewer(LibraryScope::Only(vec![movie().library]))
}

#[tokio::test]
async fn a_listing_keeps_only_what_the_grant_names() {
    let app = crate::api::test_support::test_app();
    let alice = only_films();
    let mut items = vec![movie(), episode()];
    let mut shows = vec![series()];

    keep_items(&app.state, &alice, &mut items).await.unwrap();
    keep_shows(&alice, &mut shows);

    assert_eq!(items.len(), 1);
    assert_eq!(items[0].id, movie().id);
    assert!(shows.is_empty());
}

#[tokio::test]
async fn an_unrestricted_account_keeps_every_row_untouched() {
    let app = crate::api::test_support::test_app();
    let owner = viewer(LibraryScope::All);
    let mut items = vec![movie(), episode()];

    keep_items(&app.state, &owner, &mut items).await.unwrap();

    assert_eq!(items.len(), 2);
}

#[test]
fn a_rail_emptied_by_the_grant_is_dropped_rather_than_shown_bare() {
    let alice = only_films();
    let sections = Arc::new(vec![
        Section {
            id: "mixed".into(),
            title: "Mixed".into(),
            reason: None,
            layout: Default::default(),
            notes: Default::default(),
            items: vec![
                SectionItem::Movie {
                    item: Box::new(movie()),
                },
                SectionItem::Show {
                    show: Box::new(series()),
                },
            ],
        },
        Section {
            id: "hidden".into(),
            title: "Hidden".into(),
            reason: None,
            layout: Default::default(),
            notes: Default::default(),
            items: vec![SectionItem::Show {
                show: Box::new(series()),
            }],
        },
    ]);

    let sections = keep_sections(&alice, sections);

    assert_eq!(sections.len(), 1);
    assert_eq!(sections[0].id, "mixed");
    assert_eq!(sections[0].items.len(), 1);
}

#[test]
fn an_unrestricted_account_is_handed_the_shared_rails_themselves() {
    let owner = viewer(LibraryScope::All);
    let shared = Arc::new(vec![Section::rail(
        "for-you",
        "For you".into(),
        None,
        Vec::new(),
    )]);

    let kept = keep_sections(&owner, Arc::clone(&shared));

    assert!(Arc::ptr_eq(&kept, &shared));
}

#[test]
fn a_hero_pick_outside_the_grant_becomes_no_pick_at_all() {
    let alice = only_films();

    let kept = keep_section_item(
        &alice,
        Some(SectionItem::Movie {
            item: Box::new(movie()),
        }),
    );
    let dropped = keep_section_item(
        &alice,
        Some(SectionItem::Show {
            show: Box::new(series()),
        }),
    );

    assert!(kept.is_some());
    assert!(dropped.is_none());
}

#[test]
fn a_note_about_a_hidden_entry_leaves_with_the_entry() {
    let alice = only_films();
    let sections = Arc::new(vec![Section {
        id: "new-episodes".into(),
        title: "New".into(),
        reason: None,
        layout: Default::default(),
        notes: [
            (movie().id, "Nouveau".to_string()),
            (series().id, "S2 E4".to_string()),
        ]
        .into(),
        items: vec![
            SectionItem::Movie {
                item: Box::new(movie()),
            },
            SectionItem::Show {
                show: Box::new(series()),
            },
        ],
    }]);

    let sections = keep_sections(&alice, sections);

    assert_eq!(
        sections[0].notes.keys().collect::<Vec<_>>(),
        vec![&movie().id]
    );
}

fn discovered(local_id: Option<&str>) -> DiscoverEntry {
    DiscoverEntry {
        kind: RequestKind::Movie,
        tmdb_id: 1,
        title: String::new(),
        year: None,
        poster_url: None,
        backdrop_url: None,
        overview: None,
        rating: None,
        in_library: local_id.is_some(),
        local_id: local_id.map(str::to_string),
        request_id: None,
        request_status: None,
        request_progress: None,
    }
}

#[tokio::test]
async fn a_held_viewer_hears_of_and_discovers_only_the_titles_that_pass() {
    let h = test_support::household_where_the_viewer_is_held_at_ten();
    let user = db::user_by_id(&h.app.state.db, &h.viewer_id);
    let held = viewer_of(&h.app.state, user.unwrap().unwrap())
        .await
        .unwrap();
    let hears = async |show: &str| {
        let named = NamedTitle::new(TitleKind::Show, show);
        sees_named_title(&h.app.state, &held, &named).await
    };
    let mut entries = [Some(&*h.young_film), Some(&*h.old_film), None]
        .map(discovered)
        .to_vec();

    let heard = [hears(&h.young_show).await, hears(&h.old_show).await];
    keep_discovered(&h.app.state, &held, &mut entries)
        .await
        .unwrap();

    assert_eq!(heard, [true, false]);
    let kept: Vec<_> = entries.into_iter().map(|e| e.local_id).collect();
    assert_eq!(kept, [Some(h.young_film)]);
}
